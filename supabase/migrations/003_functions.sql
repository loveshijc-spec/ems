-- 003_functions.sql — 业务 RPC（审批引擎 / 考勤 / 薪资 / 行政 / 内容）
-- 全部 SECURITY DEFINER + 显式权限校验 + 固定 search_path；审计走 fn_audit_write

-- ============ 审批人解析 ============
create or replace function fn_resolve_assignees(p_spec jsonb, p_applicant uuid) returns uuid[]
language plpgsql stable security definer set search_path = public as $$
declare v uuid[]; v_dept uuid;
begin
  select dept_id into v_dept from profiles where id = p_applicant;
  case p_spec->>'type'
    when 'user' then
      v := array[(p_spec->>'value')::uuid];
    when 'role' then
      select array_agg(ur.user_id) into v
      from user_roles ur
      where ur.role_code = (p_spec->>'value') and ur.scope = 'all'
        and exists (select 1 from profiles pr where pr.id = ur.user_id and pr.is_active);
    when 'dept_leader' then
      select array_agg(o.leader_id) into v from org_units o
      where o.id = v_dept and o.leader_id is not null
        and exists (select 1 from profiles pr where pr.id = o.leader_id and pr.is_active);
    when 'manager' then
      select array_agg(p.manager_id) into v from profiles p
      where p.id = p_applicant and p.manager_id is not null
        and exists (select 1 from profiles pr where pr.id = p.manager_id and pr.is_active);
    else v := null;
  end case;
  -- 兜底：全公司管理员
  if v is null or cardinality(v) = 0 then
    select array_agg(ur.user_id) into v
    from user_roles ur
    where ur.role_code in ('company_admin','super_admin') and ur.scope = 'all'
      and exists (select 1 from profiles pr where pr.id = ur.user_id and pr.is_active);
  end if;
  return v;
end $$;

-- ============ 提交审批 ============
create or replace function fn_submit_approval(
  p_type text, p_title text, p_form jsonb,
  p_cc uuid[] default null, p_att uuid[] default null, p_related uuid default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_req uuid; v_type approval_types%rowtype;
  v_node jsonb; v_node_id uuid; v_idx int := 0; v_assignees uuid[]; v_a uuid;
  v_f jsonb; v_missing text;
begin
  if not fn_has_perm(auth.uid(), 'appr.submit') then raise exception '无提交审批权限'; end if;
  select * into v_type from approval_types where code = p_type and active;
  if not found then raise exception '未知审批类型'; end if;

  -- 必填校验
  for v_f in select * from jsonb_array_elements(v_type.form_schema) loop
    if (v_f->>'required') = 'true' then
      if p_form->>(v_f->>'key') is null or btrim(p_form->>(v_f->>'key')) = '' then
        v_missing := coalesce(v_missing || '、', '') || (v_f->>'label');
      end if;
    end if;
  end loop;
  if v_missing is not null then raise exception '必填项缺失：%', v_missing; end if;

  insert into approval_requests (company_id, type_code, title, applicant_id, form_data, related_id)
  values (fn_company_id(), p_type, p_title, auth.uid(), p_form, p_related)
  returning id into v_req;

  -- 依模板建节点；仅第一个节点生成待办
  for v_node in select * from jsonb_array_elements(v_type.node_template) loop
    v_assignees := fn_resolve_assignees(v_node->'assignee', auth.uid());
    if v_assignees is null or cardinality(v_assignees) = 0 then
      raise exception '审批节点[%]无法解析审批人', v_node->>'name';
    end if;
    insert into approval_nodes (company_id, request_id, idx, name, sign)
    values (fn_company_id(), v_req, v_idx, v_node->>'name', coalesce(v_node->>'sign','any'))
    returning id into v_node_id;
    if v_idx = 0 then
      insert into approval_tasks (company_id, request_id, node_id, assignee_id)
      select fn_company_id(), v_req, v_node_id, u from unnest(v_assignees) u;
      perform fn_notify_many(v_assignees, '待你审批：' || p_title, '类型：' || v_type.name, '/approvals/' || v_req::text);
    end if;
    v_idx := v_idx + 1;
  end loop;

  if v_idx = 0 then raise exception '审批模板未配置节点'; end if;

  if p_cc is not null then
    insert into approval_ccs (company_id, request_id, user_id)
    select fn_company_id(), v_req, u from unnest(p_cc) u
    on conflict do nothing;
    perform fn_notify_many(p_cc, '你被抄送：' || p_title, null, '/approvals/' || v_req::text);
  end if;

  if p_att is not null then
    update attachments set owner_type = 'approval', owner_id = v_req
    where id = any(p_att) and uploaded_by = auth.uid();
  end if;

  insert into approval_actions (company_id, request_id, actor_id, action, detail)
  values (fn_company_id(), v_req, auth.uid(), 'submit', jsonb_build_object('title', p_title));

  perform fn_audit_write('approval.submit', 'approval_request', v_req::text, null,
    jsonb_build_object('type', p_type, 'title', p_title), null, null);
  return v_req;
end $$;

-- ============ 审批通过后的业务钩子 ============
create or replace function fn_post_approval_hook(p_req uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r approval_requests%rowtype; v_d date; v_e date; v_s social_items%rowtype;
begin
  select * into r from approval_requests where id = p_req;
  case r.type_code
    when 'attendance_adjustment' then
      insert into attendance_overrides (company_id, user_id, work_date, field, value, reason, source, approval_request_id, created_by)
      values (r.company_id, r.applicant_id, (r.form_data->>'work_date')::date,
        lower(r.form_data->>'check_type'), r.form_data->>'time', r.form_data->>'reason', 'approval', r.id, r.applicant_id);
      -- 覆盖打卡记录状态
      update checkins set
        check_in = case when lower(r.form_data->>'check_type') = 'check_in' then (r.form_data->>'time')::timestamptz else check_in end,
        check_out = case when lower(r.form_data->>'check_type') = 'check_out' then (r.form_data->>'time')::timestamptz else check_out end,
        in_status = case when lower(r.form_data->>'check_type') = 'check_in' then 'normal' else in_status end,
        out_status = case when lower(r.form_data->>'check_type') = 'check_out' then 'normal' else out_status end
      where user_id = r.applicant_id and work_date = (r.form_data->>'work_date')::date;
    when 'leave' then
      v_d := (r.form_data->>'start_at')::date; v_e := (r.form_data->>'end_at')::date;
      if v_e < v_d then v_e := v_d; end if;
      insert into attendance_overrides (company_id, user_id, work_date, field, value, reason, source, approval_request_id, created_by)
      select r.company_id, r.applicant_id, g::date, 'leave', r.form_data->>'leave_type', r.form_data->>'reason', 'approval', r.id, r.applicant_id
      from generate_series(v_d, v_e, interval '1 day') g
      on conflict do nothing;
    when 'overtime' then
      insert into attendance_overrides (company_id, user_id, work_date, field, value, reason, source, approval_request_id, created_by)
      values (r.company_id, r.applicant_id, (r.form_data->>'start_at')::date, 'overtime',
        r.form_data->>'hours', r.form_data->>'reason', 'approval', r.id, r.applicant_id);
    when 'purchase' then
      insert into purchase_orders (company_id, request_id, title, spec, qty, budget, status)
      values (r.company_id, r.id, r.form_data->>'item', r.form_data->>'spec',
        coalesce((r.form_data->>'qty')::int, 1), coalesce((r.form_data->>'budget')::numeric, 0), 'approved');
    when 'asset_scrap' then
      update assets set status = 'scrapped', current_user_id = null where id = r.related_id;
      insert into asset_records (company_id, asset_id, action, user_id, approval_request_id, note)
      values (r.company_id, r.related_id, 'scrap', r.applicant_id, r.id, r.form_data->>'reason');
    when 'offer' then
      update offers set status = 'approved' where id = r.related_id;
    else null;
  end case;
end $$;

-- ============ 审批操作（同意/驳回/转办/加签） ============
create or replace function fn_act_approval(
  p_request uuid, p_action text, p_comment text default null,
  p_target uuid default null, p_ip text default null
) returns text
language plpgsql security definer set search_path = public as $$
declare r approval_requests%rowtype; cn approval_nodes%rowtype; nn approval_nodes%rowtype;
  t approval_tasks%rowtype; v_done boolean; v_assignees uuid[]; v_next uuid[]; v_a uuid;
begin
  if not fn_has_perm(auth.uid(), 'appr.approve') then raise exception '无审批处理权限'; end if;
  if p_action not in ('agree','reject','transfer','addsign') then raise exception '未知操作'; end if;

  select * into r from approval_requests where id = p_request for update;
  if not found then raise exception '审批单不存在'; end if;
  if r.status <> 'pending' then raise exception '当前状态为 %，不可操作', r.status; end if;
  if r.applicant_id = auth.uid() then raise exception '不能审批自己的申请'; end if;

  select * into cn from approval_nodes
  where request_id = r.id and idx = r.current_node for update;
  select * into t from approval_tasks
  where request_id = r.id and node_id = cn.id and assignee_id = auth.uid() and status = 'pending'
  for update;

  if p_action in ('agree','reject','transfer') and not found then
    raise exception '你在当前节点无待办任务（越权或重复审批）';
  end if;

  if p_action = 'transfer' then
    if p_target is null or p_target = auth.uid() then raise exception '转办目标无效'; end if;
    if not fn_has_perm(p_target, 'appr.approve') then raise exception '转办目标无审批权限'; end if;
    update approval_tasks set status = 'transferred', comment = p_comment, acted_at = now() where id = t.id;
    insert into approval_tasks (company_id, request_id, node_id, assignee_id)
    values (r.company_id, r.id, cn.id, p_target);
    insert into approval_actions (company_id, request_id, actor_id, action, detail, ip)
    values (r.company_id, r.id, auth.uid(), 'transfer',
      jsonb_build_object('from', t.assignee_id, 'to', p_target, 'comment', p_comment), p_ip);
    perform fn_notify(p_target, '转办待审：' || r.title, p_comment, '/approvals/' || r.id::text);
    perform fn_audit_write('approval.transfer', 'approval_request', r.id::text,
      jsonb_build_object('task', t.id), jsonb_build_object('to', p_target), p_ip, null);
    return '已转办';

  elsif p_action = 'addsign' then
    if p_target is null or p_target = auth.uid() then raise exception '加签目标无效'; end if;
    if exists (select 1 from approval_tasks where node_id = cn.id and assignee_id = p_target
        and status in ('pending','approved')) then
      raise exception '该人员已参与当前节点';
    end if;
    insert into approval_tasks (company_id, request_id, node_id, assignee_id, status)
    values (r.company_id, r.id, cn.id, p_target, 'pending');
    insert into approval_actions (company_id, request_id, actor_id, action, detail, ip)
    values (r.company_id, r.id, auth.uid(), 'addsign',
      jsonb_build_object('added', p_target, 'comment', p_comment), p_ip);
    perform fn_notify(p_target, '加签待审：' || r.title, p_comment, '/approvals/' || r.id::text);
    perform fn_audit_write('approval.addsign', 'approval_request', r.id::text,
      null, jsonb_build_object('added', p_target), p_ip, null);
    return '已加签';

  elsif p_action = 'agree' then
    update approval_tasks set status = 'approved', comment = p_comment, acted_at = now() where id = t.id;
    v_done := case cn.sign
      when 'any' then exists (select 1 from approval_tasks where node_id = cn.id and status = 'approved')
      else not exists (select 1 from approval_tasks where node_id = cn.id and status = 'pending')
    end;
    insert into approval_actions (company_id, request_id, actor_id, action, detail, ip)
    values (r.company_id, r.id, auth.uid(), 'agree',
      jsonb_build_object('node', cn.name, 'comment', p_comment), p_ip);

    if not v_done then return '已同意，等待同节点其他审批人'; end if;

    update approval_nodes set status = 'approved' where id = cn.id;
    select * into nn from approval_nodes
    where request_id = r.id and idx = cn.idx + 1;
    if found then
      update approval_requests set current_node = cn.idx + 1 where id = r.id;
      -- 从节点创建时已生成任务？否——节点任务仅在到达时创建
      insert into approval_tasks (company_id, request_id, node_id, assignee_id, status)
      select r.company_id, r.id, nn.id, u, 'pending'
      from fn_node_assignees(r.id, nn.id) u;
      perform fn_notify_many(array(select assignee_id from approval_tasks where node_id = nn.id and status = 'pending'),
        '待你审批：' || r.title, null, '/approvals/' || r.id::text);
      perform fn_audit_write('approval.advance', 'approval_request', r.id::text,
        jsonb_build_object('node', cn.name), jsonb_build_object('node', nn.name), p_ip, null);
      return '已同意，流转至下一节点';
    else
      update approval_requests set status = 'approved', finished_at = now() where id = r.id;
      insert into approval_actions (company_id, request_id, actor_id, action, detail, ip)
      values (r.company_id, r.id, auth.uid(), 'finish', jsonb_build_object('result','approved'), p_ip);
      perform fn_post_approval_hook(r.id);
      perform fn_notify(r.applicant_id, '审批通过：' || r.title, null, '/approvals/' || r.id::text);
      perform fn_audit_write('approval.approved', 'approval_request', r.id::text, null,
        jsonb_build_object('type', r.type_code, 'hook_done', true), p_ip, null);
      return '审批已通过并生效';
    end if;

  else -- reject
    update approval_tasks set status = 'rejected', comment = p_comment, acted_at = now() where id = t.id;
    update approval_nodes set status = 'rejected' where id = cn.id;
    update approval_nodes set status = 'skipped' where request_id = r.id and status = 'pending' and idx > cn.idx;
    update approval_tasks set status = 'rejected', comment = '流程被驳回', acted_at = now()
      where request_id = r.id and status = 'pending';
    update approval_requests set status = 'rejected', finished_at = now(), result_note = p_comment where id = r.id;
    if r.type_code = 'offer' and r.related_id is not null then
      update offers set status = 'rejected' where id = r.related_id and status = 'pending';
    end if;
    insert into approval_actions (company_id, request_id, actor_id, action, detail, ip)
    values (r.company_id, r.id, auth.uid(), 'reject',
      jsonb_build_object('node', cn.name, 'comment', p_comment), p_ip);
    perform fn_notify(r.applicant_id, '审批被驳回：' || r.title, p_comment, '/approvals/' || r.id::text);
    perform fn_audit_write('approval.rejected', 'approval_request', r.id::text, null,
      jsonb_build_object('comment', p_comment), p_ip, null);
    return '已驳回';
  end if;
end $$;

-- 节点审批人（提交时解析并暂存于节点：此处按模板重新解析）
create or replace function fn_node_assignees(p_request uuid, p_node uuid) returns setof uuid
language plpgsql stable security definer set search_path = public as $$
declare r approval_requests%rowtype; n approval_nodes%rowtype; v_t approval_types%rowtype;
  v_tpl jsonb; v_spec jsonb; v_ids uuid[];
begin
  select * into r from approval_requests where id = p_request;
  select * into n from approval_nodes where id = p_node;
  select * into v_t from approval_types where code = r.type_code;
  v_tpl := v_t.node_template;
  v_spec := v_tpl->(n.idx::int);
  if v_spec is null then return; end if;
  v_ids := fn_resolve_assignees(v_spec->'assignee', r.applicant_id);
  return query select unnest(coalesce(v_ids, array[]::uuid[]));
end $$;

-- ============ 撤回 / 评论 ============
create or replace function fn_withdraw_approval(p_request uuid, p_ip text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r approval_requests%rowtype;
begin
  select * into r from approval_requests where id = p_request for update;
  if not found then raise exception '审批单不存在'; end if;
  if r.applicant_id <> auth.uid() then raise exception '仅发起人可撤回'; end if;
  if r.status <> 'pending' then raise exception '当前状态不可撤回'; end if;
  update approval_requests set status = 'withdrawn', finished_at = now() where id = r.id;
  update approval_tasks set status = 'rejected', comment = '发起人撤回', acted_at = now()
    where request_id = r.id and status = 'pending';
  update approval_nodes set status = 'skipped' where request_id = r.id and status = 'pending';
  insert into approval_actions (company_id, request_id, actor_id, action, ip)
  values (r.company_id, r.id, auth.uid(), 'withdraw', p_ip);
  perform fn_audit_write('approval.withdraw', 'approval_request', r.id::text, null, null, p_ip, null);
end $$;

create or replace function fn_comment_approval(p_request uuid, p_comment text, p_ip text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r approval_requests%rowtype;
begin
  select * into r from approval_requests where id = p_request;
  if not found then raise exception '审批单不存在'; end if;
  if not fn_can_see_request(p_request) then raise exception '无权评论该单'; end if;
  insert into approval_actions (company_id, request_id, actor_id, action, detail, ip)
  values (r.company_id, r.id, auth.uid(), 'comment', jsonb_build_object('text', p_comment), p_ip);
end $$;

create or replace function fn_cc_mark_read(p_request uuid) returns void
language sql security definer set search_path = public as $$
  update approval_ccs set read_at = now()
  where request_id = p_request and user_id = auth.uid() and read_at is null
$$;

-- ============ 考勤打卡 ============
create or replace function fn_do_checkin(p_kind text, p_ip text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_date date := (now() at time zone 'Asia/Shanghai')::date;
  v_now timestamptz := now(); v_shift shift_types%rowtype; v_grp attendance_groups%rowtype;
  v_sched schedules%rowtype; v_status text; v_rec checkins%rowtype;
begin
  if not fn_has_perm(v_uid, 'att.self') then raise exception '无考勤权限'; end if;
  if p_kind not in ('in','out') then raise exception '参数错误'; end if;

  select * into v_sched from schedules where user_id = v_uid and work_date = v_date;
  if found and v_sched.shift_id is null then raise exception '今日为休息日，无需打卡'; end if;
  if found then
    select * into v_shift from shift_types where id = v_sched.shift_id;
  else
    select g.* into v_grp from attendance_groups g
    join attendance_group_members m on m.group_id = g.id
    where m.user_id = v_uid limit 1;
    if not found then raise exception '未配置考勤组，请联系管理员'; end if;
    if not (extract(isodow from v_date)::int = any(v_grp.workdays)) then
      raise exception '今日为休息日，无需打卡';
    end if;
    select * into v_shift from shift_types where id = v_grp.shift_id;
    if not found then raise exception '未配置班次'; end if;
  end if;

  if p_kind = 'in' then
    v_status := case when (v_now at time zone 'Asia/Shanghai')::time
      > v_shift.start_time + make_interval(mins => v_shift.grace_minutes) then 'late' else 'normal' end;
    insert into checkins (company_id, user_id, work_date, check_in, in_status)
    values (fn_company_id(), v_uid, v_date, v_now, v_status)
    on conflict (user_id, work_date) do update
      set check_in = excluded.check_in, in_status = excluded.in_status
    returning * into v_rec;
  else
    select * into v_rec from checkins where user_id = v_uid and work_date = v_date for update;
    if not found or v_rec.check_in is null then raise exception '请先打上班卡'; end if;
    v_status := case when (v_now at time zone 'Asia/Shanghai')::time
      < v_shift.end_time - make_interval(mins => v_shift.grace_minutes) then 'early' else 'normal' end;
    update checkins set check_out = v_now, out_status = v_status
    where user_id = v_uid and work_date = v_date
    returning * into v_rec;
  end if;

  perform fn_audit_write('attendance.' || p_kind, 'checkin', v_rec.id::text, null,
    jsonb_build_object('date', v_date, 'status', v_status), p_ip, null);
  return to_jsonb(v_rec);
end $$;

-- ============ 月度考勤汇总 ============
create or replace function fn_att_summary(p_from date, p_to date)
returns table(user_id uuid, full_name text, dept_name text, required_days int, present_days int,
  late_count int, early_count int, missing_count int, leave_days int, overtime_hours numeric, adjustment_count int)
language plpgsql stable security definer set search_path = public as $$
declare v_visible uuid[];
begin
  v_visible := array(select fn_visible_user_ids(auth.uid(), 'att.dept.read'));
  return query
  with dates as (select generate_series(p_from, p_to, interval '1 day')::date d),
  req as (
    select p.id uid, d.d
    from profiles p cross join dates d
    where p.is_active and p.company_id = fn_company_id() and p.id = any(v_visible)
      and (
        exists (select 1 from schedules s where s.user_id = p.id and s.work_date = d.d and s.shift_id is not null)
        or (
          not exists (select 1 from schedules s where s.user_id = p.id and s.work_date = d.d)
          and exists (
            select 1 from attendance_group_members m
            join attendance_groups g on g.id = m.group_id
            where m.user_id = p.id and extract(isodow from d.d)::int = any(g.workdays)
          )
        )
      )
  ),
  agg as (
    select r.uid,
      count(*)::int as required_days,
      count(c.id) filter (where c.check_in is not null)::int as present_days,
      count(*) filter (where c.in_status = 'late')::int as late_count,
      count(*) filter (where c.out_status = 'early')::int as early_count,
      count(*) filter (where c.check_in is null)::int as missing_count
    from req r left join checkins c on c.user_id = r.uid and c.work_date = r.d
    group by r.uid
  )
  select a.uid, p.full_name, coalesce(o.name,'-'),
    a.required_days, a.present_days, a.late_count, a.early_count, a.missing_count,
    (select count(distinct ov.work_date)::int from attendance_overrides ov
      where ov.user_id = a.uid and ov.field = 'leave' and ov.work_date between p_from and p_to),
    coalesce((select sum(ov.value::numeric) from attendance_overrides ov
      where ov.user_id = a.uid and ov.field = 'overtime' and ov.work_date between p_from and p_to), 0),
    (select count(distinct ov.work_date)::int from attendance_overrides ov
      where ov.user_id = a.uid and ov.field in ('check_in','check_out') and ov.work_date between p_from and p_to)
  from agg a join profiles p on p.id = a.uid left join org_units o on o.id = p.dept_id
  order by 2;
end $$;

-- ============ 薪资 ============
create or replace function fn_sal_amount(p_user uuid, p_code text, p_date date) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select amount from employee_salaries where user_id = p_user and item_code = p_code
      and effective_from <= p_date order by effective_from desc limit 1),
    (select default_amount from salary_items where company_id = fn_company_id() and code = p_code),
    0)
$$;

create or replace function fn_payroll_generate(p_month text, p_ip text default null) returns int
language plpgsql security definer set search_path = public as $$
declare v_count int := 0; v_period_id uuid; v_status text;
  p profiles%rowtype; s social_items%rowtype;
  v_d date; v_base numeric; v_allow numeric; v_ot numeric; v_hourly numeric; v_ot_pay numeric;
  v_gross numeric; v_soc numeric; v_sb numeric; v_socdet jsonb;
  v_taxable numeric; v_cum_prev numeric; v_tax_prev numeric; v_cum numeric;
  v_rate numeric; v_qd numeric; v_tax numeric; v_net numeric; v_lines jsonb;
begin
  if not fn_has_perm(auth.uid(), 'pay.admin') then raise exception '需要薪资管理权限'; end if;
  if p_month !~ '^\d{4}-\d{2}$' then raise exception '月份格式应为 YYYY-MM'; end if;
  v_d := (p_month || '-01')::date;

  insert into payroll_periods (company_id, year_month, created_by)
  values (fn_company_id(), p_month, auth.uid())
  on conflict (company_id, year_month) do update set created_by = excluded.created_by
  returning id into v_period_id;

  select status into v_status from payroll_periods where id = v_period_id;
  if v_status = 'sealed' then raise exception '该周期已封存，不可重新生成'; end if;

  delete from payslips where period_id = v_period_id;

  for p in select * from profiles where company_id = fn_company_id() and is_active loop
    v_base := fn_sal_amount(p.id, 'base', v_d);
    select coalesce(sum(fn_sal_amount(p.id, si.code, v_d)), 0) into v_allow
    from salary_items si
    where si.company_id = fn_company_id() and si.kind = 'earning' and si.code not in ('base','overtime_hourly');

    select coalesce(sum(ov.value::numeric), 0) into v_ot
    from attendance_overrides ov
    where ov.user_id = p.id and ov.field = 'overtime' and to_char(ov.work_date, 'YYYY-MM') = p_month;

    v_hourly := fn_sal_amount(p.id, 'overtime_hourly', v_d);
    if v_hourly = 0 then v_hourly := round(v_base / 21.75 / 8, 2); end if;
    v_ot_pay := round(v_hourly * v_ot, 2);
    v_gross := round(v_base + v_allow + v_ot_pay, 2);

    v_soc := 0; v_socdet := '[]'::jsonb;
    for s in select * from social_items where company_id = fn_company_id() and active loop
      v_sb := case when s.base_cap > 0 then least(v_base, s.base_cap) else v_base end;
      v_sb := greatest(v_sb, s.base_floor);
      v_soc := v_soc + round(v_sb * s.personal_rate, 2);
      v_socdet := v_socdet || jsonb_build_object(
        'code', s.code, 'name', s.name, 'base', v_sb,
        'personal', round(v_sb * s.personal_rate, 2), 'company', round(v_sb * s.company_rate, 2));
    end loop;

    -- 简化累计预扣：本期应纳税所得额 = 税前 - 个人社保 - 5000
    v_taxable := greatest(0, v_gross - v_soc - 5000);
    select coalesce(sum(ps.gross - ps.social_personal - 5000), 0), coalesce(sum(ps.tax), 0)
      into v_cum_prev, v_tax_prev
    from payslips ps join payroll_periods pp on pp.id = ps.period_id
    where ps.user_id = p.id and left(pp.year_month, 4) = left(p_month, 4) and pp.year_month < p_month;
    v_cum := v_cum_prev + v_taxable;
    select rate, quick_deduction into v_rate, v_qd
    from tax_brackets
    where v_cum >= floor and (ceiling is null or v_cum < ceiling)
    order by floor desc limit 1;
    if v_rate is null then v_rate := 0.03; v_qd := 0; end if;
    v_tax := greatest(0, round(v_cum * v_rate - v_qd, 2) - v_tax_prev);
    v_net := round(v_gross - v_soc - v_tax, 2);

    v_lines := jsonb_build_object(
      'base', v_base, 'allowances', v_allow, 'overtime_hours', v_ot, 'overtime_pay', v_ot_pay,
      'gross', v_gross, 'social_detail', v_socdet, 'social_personal', v_soc,
      'cum_taxable', v_cum, 'rate', v_rate, 'quick_deduction', v_qd, 'tax_prev', v_tax_prev, 'tax', v_tax,
      'formula', 'tax = max(0, 累计应纳税所得额×税率-速算扣除数 - 此前已扣税)；本期应纳税所得额=税前-个人社保-5000');

    insert into payslips (company_id, period_id, user_id, base, allowances, overtime_pay,
      gross, social_personal, tax, net, lines)
    values (fn_company_id(), v_period_id, p.id, v_base, v_allow, v_ot_pay,
      v_gross, v_soc, v_tax, v_net, v_lines);
    v_count := v_count + 1;
  end loop;

  update payroll_periods set generated_at = now() where id = v_period_id;
  perform fn_audit_write('payroll.generate', 'payroll_period', v_period_id::text, null,
    jsonb_build_object('month', p_month, 'count', v_count), p_ip, null);
  return v_count;
end $$;

create or replace function fn_payroll_seal(p_month text, p_ip text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_n int;
begin
  if not fn_has_perm(auth.uid(), 'pay.admin') then raise exception '需要薪资管理权限'; end if;
  select id into v_id from payroll_periods where company_id = fn_company_id() and year_month = p_month for update;
  if not found then raise exception '周期不存在'; end if;
  select count(*) into v_n from payslips where period_id = v_id;
  if v_n = 0 then raise exception '尚未生成工资单，无法封存'; end if;
  update payroll_periods set status = 'sealed', sealed_at = now() where id = v_id;
  perform fn_audit_write('payroll.seal', 'payroll_period', v_id::text, null,
    jsonb_build_object('month', p_month, 'slips', v_n), p_ip, null);
end $$;

-- ============ 会议室 ============
create or replace function fn_book_room(p_room uuid, p_title text, p_start timestamptz, p_end timestamptz, p_ip text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_conflict timestamptz;
begin
  if not fn_has_perm(auth.uid(), 'room.book') then raise exception '无预订权限'; end if;
  if p_end <= p_start then raise exception '结束时间必须晚于开始时间'; end if;
  select b.start_at into v_conflict from room_bookings b
  where b.room_id = p_room and b.status = 'booked'
    and b.start_at < p_end and b.end_at > p_start
  limit 1;
  if v_conflict is not null then
    raise exception '时间段冲突：已有预订开始于 %', v_conflict;
  end if;
  insert into room_bookings (company_id, room_id, user_id, title, start_at, end_at)
  values (fn_company_id(), p_room, auth.uid(), p_title, p_start, p_end) returning id into v_id;
  perform fn_audit_write('room.book', 'room_booking', v_id::text, null,
    jsonb_build_object('room', p_room, 'start', p_start, 'end', p_end), p_ip, null);
  return v_id;
end $$;

create or replace function fn_cancel_booking(p_id uuid, p_ip text default null) returns void
language plpgsql security definer set search_path = public as $$
declare b room_bookings%rowtype;
begin
  select * into b from room_bookings where id = p_id for update;
  if not found then raise exception '预订不存在'; end if;
  if b.user_id <> auth.uid() and not fn_has_perm(auth.uid(), 'asset.admin') then
    raise exception '仅本人或管理员可取消';
  end if;
  update room_bookings set status = 'cancelled' where id = p_id;
  perform fn_audit_write('room.cancel', 'room_booking', p_id::text, null, null, p_ip, null);
end $$;

-- ============ 办公用品 ============
create or replace function fn_supply_take(p_supply uuid, p_qty int, p_note text default null, p_ip text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_stock int;
begin
  if not fn_has_perm(auth.uid(), 'supply.read') then raise exception '无权限'; end if;
  if p_qty is null or p_qty <= 0 then raise exception '数量必须大于 0'; end if;
  select stock into v_stock from supplies where id = p_supply for update;
  if not found then raise exception '物品不存在'; end if;
  if v_stock < p_qty then raise exception '库存不足：当前 %', v_stock; end if;
  update supplies set stock = stock - p_qty where id = p_supply;
  insert into supply_records (company_id, supply_id, user_id, qty, action, note)
  values (fn_company_id(), p_supply, auth.uid(), p_qty, 'out', p_note);
  perform fn_audit_write('supply.take', 'supply', p_supply::text, jsonb_build_object('stock', v_stock),
    jsonb_build_object('stock', v_stock - p_qty, 'qty', p_qty), p_ip, null);
end $$;

create or replace function fn_supply_restock(p_supply uuid, p_qty int, p_note text default null, p_ip text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not fn_has_perm(auth.uid(), 'supply.admin') then raise exception '需要行政权限'; end if;
  if p_qty is null or p_qty <= 0 then raise exception '数量必须大于 0'; end if;
  update supplies set stock = stock + p_qty where id = p_supply;
  insert into supply_records (company_id, supply_id, user_id, qty, action, note)
  values (fn_company_id(), p_supply, auth.uid(), p_qty, 'in', p_note);
  perform fn_audit_write('supply.restock', 'supply', p_supply::text, null, jsonb_build_object('qty', p_qty), p_ip, null);
end $$;

create or replace function fn_purchase_arrive(p_po uuid, p_supply uuid, p_ip text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_qty int; v_title text;
begin
  if not fn_has_perm(auth.uid(), 'supply.admin') then raise exception '需要行政权限'; end if;
  select qty, title into v_qty, v_title from purchase_orders where id = p_po for update;
  if not found then raise exception '采购单不存在'; end if;
  update purchase_orders set status = 'arrived', arrived_at = now(), supply_id = p_supply where id = p_po;
  if p_supply is not null then
    update supplies set stock = stock + v_qty where id = p_supply;
    insert into supply_records (company_id, supply_id, user_id, qty, action, note)
    values (fn_company_id(), p_supply, auth.uid(), v_qty, 'in', '采购到货入库：' || v_title);
  end if;
  perform fn_audit_write('purchase.arrive', 'purchase_order', p_po::text, null,
    jsonb_build_object('supply', p_supply, 'qty', v_qty), p_ip, null);
end $$;

-- ============ 资产 ============
create or replace function fn_asset_borrow(p_asset uuid, p_note text default null, p_ip text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_status text;
begin
  if not fn_has_perm(auth.uid(), 'asset.read') then raise exception '无权限'; end if;
  select status into v_status from assets where id = p_asset for update;
  if not found then raise exception '资产不存在'; end if;
  if v_status <> 'idle' then raise exception '资产当前状态为 %，不可领用', v_status; end if;
  update assets set status = 'in_use', current_user_id = auth.uid() where id = p_asset;
  insert into asset_records (company_id, asset_id, action, user_id, note)
  values (fn_company_id(), p_asset, 'borrow', auth.uid(), p_note);
  perform fn_audit_write('asset.borrow', 'asset', p_asset::text, jsonb_build_object('status', v_status),
    jsonb_build_object('status', 'in_use', 'user', auth.uid()), p_ip, null);
end $$;

create or replace function fn_asset_return(p_asset uuid, p_note text default null, p_ip text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v assets;
begin
  select * into v from assets where id = p_asset for update;
  if not found then raise exception '资产不存在'; end if;
  if v.status <> 'in_use' then raise exception '资产当前状态为 %，不可归还', v.status; end if;
  if v.current_user_id <> auth.uid() and not fn_has_perm(auth.uid(), 'asset.admin') then
    raise exception '仅使用人或管理员可归还';
  end if;
  update assets set status = 'idle', current_user_id = null where id = p_asset;
  insert into asset_records (company_id, asset_id, action, user_id, note)
  values (fn_company_id(), p_asset, 'return', v.current_user_id, p_note);
  perform fn_audit_write('asset.return', 'asset', p_asset::text, jsonb_build_object('status', v.status),
    jsonb_build_object('status', 'idle'), p_ip, null);
end $$;

-- ============ 公告 ============
create or replace function fn_announce_publish(p_id uuid, p_ip text default null) returns void
language plpgsql security definer set search_path = public as $$
declare a announcements%rowtype; v_users uuid[];
begin
  if not fn_has_perm(auth.uid(), 'ann.admin') then raise exception '需要公告权限'; end if;
  select * into a from announcements where id = p_id for update;
  if not found then raise exception '公告不存在'; end if;
  if a.status = 'published' then raise exception '已是发布状态'; end if;
  update announcements set status = 'published', published_at = now(), withdrawn_at = null where id = p_id;
  if a.target_type = 'all' then
    select array_agg(id) into v_users from profiles where company_id = fn_company_id() and is_active;
  else
    select array_agg(id) into v_users from profiles
    where company_id = fn_company_id() and is_active and dept_id = any(a.target_dept_ids);
  end if;
  perform fn_notify_many(coalesce(v_users, array[]::uuid[]), '新公告：' || a.title, null, '/announcements/' || a.id::text);
  perform fn_audit_write('ann.publish', 'announcement', a.id::text,
    jsonb_build_object('status', a.status), jsonb_build_object('status','published'), p_ip, null);
end $$;

create or replace function fn_announce_withdraw(p_id uuid, p_ip text default null) returns void
language plpgsql security definer set search_path = public as $$
declare a announcements%rowtype;
begin
  if not fn_has_perm(auth.uid(), 'ann.admin') then raise exception '需要公告权限'; end if;
  select * into a from announcements where id = p_id for update;
  if not found then raise exception '公告不存在'; end if;
  update announcements set status = 'withdrawn', withdrawn_at = now() where id = p_id;
  perform fn_audit_write('ann.withdraw', 'announcement', a.id::text,
    jsonb_build_object('status', a.status), jsonb_build_object('status','withdrawn'), p_ip, null);
end $$;

create or replace function fn_announce_read(p_id uuid) returns void
language sql security definer set search_path = public as $$
  insert into announcement_reads (company_id, announcement_id, user_id)
  values (fn_company_id(), p_id, auth.uid())
  on conflict do nothing
$$;

-- ============ 知识库（含版本） ============
create or replace function fn_kb_save(p_category uuid, p_title text, p_content text,
  p_status text, p_article uuid default null, p_ip text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_ver int;
begin
  if not fn_has_perm(auth.uid(), 'kb.read') then raise exception '无权限'; end if;
  if p_status not in ('draft','published') then raise exception '状态错误'; end if;
  if p_article is null then
    insert into kb_articles (company_id, category_id, title, content, status, current_version, created_by)
    values (fn_company_id(), p_category, p_title, p_content, p_status, 1, auth.uid())
    returning id into v_id;
    v_ver := 1;
  else
    select current_version + 1 into v_ver from kb_articles where id = p_article for update;
    if not found then raise exception '文章不存在'; end if;
    if not fn_has_perm(auth.uid(), 'kb.admin') and
       not exists (select 1 from kb_articles where id = p_article and created_by = auth.uid()) then
      raise exception '仅作者或管理员可编辑';
    end if;
    update kb_articles set category_id = p_category, title = p_title, content = p_content,
      status = p_status, current_version = v_ver, updated_at = now()
    where id = p_article returning id into v_id;
  end if;
  insert into kb_versions (company_id, article_id, version, title, content, editor_id)
  values (fn_company_id(), v_id, v_ver, p_title, p_content, auth.uid());
  perform fn_audit_write('kb.save', 'kb_article', v_id::text, null,
    jsonb_build_object('version', v_ver, 'status', p_status), p_ip, null);
  return v_id;
end $$;

-- ============ 附件登记（上传后登记元数据） ============
create or replace function fn_create_attachment(p_bucket text, p_path text, p_name text,
  p_size bigint, p_ctype text, p_owner_type text default 'other', p_owner_id uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_bucket not in ('attachments','resumes') then raise exception '非法桶'; end if;
  if p_path !~ ('^u/' || auth.uid()::text || '/') then raise exception '路径必须位于本人目录'; end if;
  insert into attachments (company_id, bucket, path, name, size, content_type, owner_type, owner_id, uploaded_by)
  values (fn_company_id(), p_bucket, p_path, p_name, p_size, p_ctype, p_owner_type, p_owner_id, auth.uid())
  returning id into v_id;
  return v_id;
end $$;

-- ============ 通讯录（选择器用：仅必要字段） ============
create or replace function fn_list_directory()
returns table(id uuid, full_name text, dept_name text, position_name text, dept_id uuid, is_active boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, coalesce(o.name,'-'), coalesce(pos.name,'-'), p.dept_id, p.is_active
  from profiles p
  left join org_units o on o.id = p.dept_id
  left join positions pos on pos.id = p.position_id
  where p.company_id = fn_company_id()
  order by p.is_active desc, p.full_name
$$;

-- ============ 工作台数据（本人视角） ============
create or replace function fn_my_dashboard() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_today date := (now() at time zone 'Asia/Shanghai')::date;
  v_month text := to_char(now() at time zone 'Asia/Shanghai', 'YYYY-MM');
begin
  return jsonb_build_object(
    'todo_approvals', (select count(*) from approval_tasks t join approval_requests r on r.id = t.request_id
      where t.assignee_id = v_uid and t.status = 'pending' and r.status = 'pending'),
    'my_pending', (select count(*) from approval_requests where applicant_id = v_uid and status = 'pending'),
    'cc_unread', (select count(*) from approval_ccs where user_id = v_uid and read_at is null),
    'unread_notifs', (select count(*) from notifications where user_id = v_uid and read_at is null),
    'open_tasks', (select count(*) from tasks where assignee_id = v_uid and status <> 'done'),
    'today_checkin', (select to_jsonb(c) from checkins c where c.user_id = v_uid and c.work_date = v_today),
    'month_late', (select count(*) from checkins where user_id = v_uid and in_status = 'late'
      and to_char(work_date, 'YYYY-MM') = v_month),
    'month_overtime', (select coalesce(sum(ov.value::numeric), 0) from attendance_overrides ov
      where ov.user_id = v_uid and ov.field = 'overtime' and to_char(ov.work_date, 'YYYY-MM') = v_month),
    'unread_announcements', (select count(*) from announcements a
      where a.status = 'published' and fn_ann_visible(a.id)
      and not exists (select 1 from announcement_reads ar where ar.announcement_id = a.id and ar.user_id = v_uid)),
    'today', v_today
  );
end $$;

-- ============ 管理看板（真实统计） ============
create or replace function fn_admin_dashboard() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not fn_has_perm(auth.uid(), 'dash.admin') then raise exception '需要看板权限'; end if;
  return jsonb_build_object(
    'headcount', (select count(*) from profiles where company_id = fn_company_id() and is_active),
    'new_hires_30d', (select count(*) from profiles where company_id = fn_company_id() and is_active
      and hired_at > current_date - 30),
    'pending_approvals', (select count(*) from approval_requests where status = 'pending'),
    'avg_approval_hours', (select round(coalesce(avg(extract(epoch from (finished_at - submitted_at)) / 3600), 0)::numeric, 1)
      from approval_requests where finished_at is not null and submitted_at > now() - interval '30 days'),
    'late_30d', (select count(*) from checkins where in_status = 'late' and work_date > current_date - 30),
    'missing_30d', (select count(*) from checkins where in_status = 'missing' and work_date > current_date - 30),
    'open_jobs', (select count(*) from jobs where status = 'open'),
    'candidates_pipeline', (select count(*) from candidates where stage not in ('hired','rejected')),
    'opps_open_amount', (select coalesce(sum(amount), 0) from opportunities where stage not in ('won','lost')),
    'won_amount_90d', (select coalesce(sum(amount), 0) from opportunities
      where stage = 'won' and created_at > now() - interval '90 days'),
    'active_projects', (select count(*) from projects where status in ('planning','active')),
    'open_tasks', (select count(*) from tasks where status <> 'done'),
    'assets_in_use', (select count(*) from assets where status = 'in_use'),
    'low_supplies', (select count(*) from supplies where stock <= alert_stock),
    'bookings_today', (select count(*) from room_bookings
      where status = 'booked' and (start_at at time zone 'Asia/Shanghai')::date = (now() at time zone 'Asia/Shanghai')::date),
    'published_announcements', (select count(*) from announcements where status = 'published'),
    'payroll_last', (select max(year_month) from payroll_periods where status = 'sealed'),
    'today', (now() at time zone 'Asia/Shanghai')::date
  );
end $$;
