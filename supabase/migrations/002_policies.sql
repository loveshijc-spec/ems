-- 002_policies.sql — RLS 策略 + 可见性函数 + Storage
-- 依赖 001_schema.sql

-- ================= 可见性辅助 =================
create or replace function fn_can_see_request(p_req uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare r approval_requests%rowtype;
begin
  select * into r from approval_requests where id = p_req;
  if not found then return false; end if;
  return r.applicant_id = auth.uid()
    or exists (select 1 from approval_tasks t where t.request_id = p_req and t.assignee_id = auth.uid())
    or exists (select 1 from approval_ccs c where c.request_id = p_req and c.user_id = auth.uid())
    or fn_has_perm(auth.uid(), 'appr.manage')
    or exists (select 1 from fn_visible_user_ids(auth.uid(), 'appr.approve') v where v = r.applicant_id)
    or exists (select 1 from profiles p where p.id = r.applicant_id and p.manager_id = auth.uid());
end $$;

create or replace function fn_crm_visible(p_customer uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from customers c
    where c.id = p_customer
      and exists (select 1 from fn_visible_user_ids(auth.uid(), 'crm.read') v where v = c.owner_id)
  )
$$;

create or replace function fn_proj_visible(p_proj uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select fn_has_perm(auth.uid(), 'proj.admin')
    or fn_perm_scope(auth.uid(), 'proj.read') = 'all'
    or exists (select 1 from projects p where p.id = p_proj and p.owner_id = auth.uid())
    or exists (select 1 from project_members m where m.project_id = p_proj and m.user_id = auth.uid())
$$;

create or replace function fn_ann_visible(p_ann uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare a announcements%rowtype; my_dept uuid;
begin
  select * into a from announcements where id = p_ann;
  if not found then return false; end if;
  if fn_has_perm(auth.uid(), 'ann.admin') then return true; end if;
  if a.created_by = auth.uid() then return true; end if;
  if a.status <> 'published' then return false; end if;
  if a.target_type = 'all' then return true; end if;
  select dept_id into my_dept from profiles where id = auth.uid();
  return my_dept is not null and my_dept = any(a.target_dept_ids);
end $$;

create or replace function fn_attachment_visible(p_att uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare a attachments%rowtype; p text;
begin
  select * into a from attachments where id = p_att;
  if not found then return false; end if;
  if a.uploaded_by = auth.uid() then return true; end if;
  if fn_has_perm(auth.uid(), 'sys.admin') then return true; end if;
  if a.owner_type = 'approval' and a.owner_id is not null then
    return fn_can_see_request(a.owner_id);
  end if;
  p := case a.owner_type
    when 'candidate' then 'recruit.read'
    when 'contract'  then 'crm.read'
    when 'article'   then 'kb.read'
    when 'employee'  then 'emp.read'
    when 'asset'     then 'asset.read'
    else null end;
  return p is not null and fn_has_perm(auth.uid(), p);
end $$;

-- 本人权限点（含超管全量）
create or replace function fn_my_perms(p_user uuid) returns setof text
language sql stable security definer set search_path = public as $$
  select rp.perm_code from user_roles ur
  join role_permissions rp on rp.role_code = ur.role_code
  where ur.user_id = p_user
  union
  select p.code from permissions p
  where exists (select 1 from user_roles ur where ur.user_id = p_user and ur.role_code = 'super_admin')
$$;

-- 员工自助更新不可改组织字段
create or replace function fn_guard_profile_self() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not fn_has_perm(auth.uid(), 'emp.write') then
    if new.dept_id is distinct from old.dept_id
      or new.position_id is distinct from old.position_id
      or new.manager_id is distinct from old.manager_id
      or new.is_active is distinct from old.is_active
      or new.emp_no is distinct from old.emp_no
      or new.company_id is distinct from old.company_id
      or new.hired_at is distinct from old.hired_at then
      raise exception '无权限修改组织归属字段';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_profile on profiles;
create trigger trg_guard_profile before update on profiles
for each row execute function fn_guard_profile_self();

-- ================= 启用 RLS =================
do $$ declare t text;
begin
  foreach t in array array[
    'companies','org_units','positions','profiles','employments',
    'roles','permissions','role_permissions','user_roles','login_attempts','audit_logs',
    'approval_types','approval_requests','approval_nodes','approval_tasks','approval_actions','approval_ccs','attachments',
    'shift_types','attendance_groups','attendance_group_members','schedules','checkins','attendance_overrides',
    'salary_items','employee_salaries','social_items','tax_brackets','payroll_periods','payslips',
    'jobs','candidates','interviews','offers',
    'customers','contacts','follow_ups','opportunities','contracts','payment_plans',
    'projects','project_members','milestones','tasks','timesheets',
    'assets','asset_records','supplies','supply_records','purchase_orders','meeting_rooms','room_bookings',
    'announcements','announcement_reads','kb_categories','kb_articles','kb_versions',
    'dicts','dict_items','system_params','notifications'
  ]
  loop
    execute format('alter table %I enable row level security;', t);
  end loop;
end $$;

-- ================= 策略（幂等：先删后建） =================

-- 简写：先逐表 drop policy if exists（按表名），再创建
drop policy if exists profiles_select on profiles;
create policy profiles_select on profiles for select using (
  id = auth.uid()
  or fn_has_perm(auth.uid(), 'org.read')
  or exists (select 1 from fn_visible_user_ids(auth.uid(), 'emp.read') v where v = id)
);
drop policy if exists profiles_update on profiles;
create policy profiles_update on profiles for update using (
  id = auth.uid() or fn_has_perm(auth.uid(), 'emp.write')
);
drop policy if exists profiles_insert on profiles;
create policy profiles_insert on profiles for insert with check (fn_has_perm(auth.uid(), 'emp.write'));
drop policy if exists profiles_delete on profiles;
create policy profiles_delete on profiles for delete using (fn_has_perm(auth.uid(), 'emp.write'));

drop policy if exists org_select on org_units;
create policy org_select on org_units for select using (true);
drop policy if exists org_write on org_units;
create policy org_write on org_units for all using (fn_has_perm(auth.uid(), 'org.write'))
  with check (fn_has_perm(auth.uid(), 'org.write'));

drop policy if exists pos_select on positions;
create policy pos_select on positions for select using (true);
drop policy if exists pos_write on positions;
create policy pos_write on positions for all using (fn_has_perm(auth.uid(), 'org.write'))
  with check (fn_has_perm(auth.uid(), 'org.write'));

drop policy if exists emp_sel on employments;
create policy emp_sel on employments for select using (
  user_id = auth.uid()
  or fn_has_perm(auth.uid(), 'org.read')
  or exists (select 1 from fn_visible_user_ids(auth.uid(), 'emp.read') v where v = user_id)
);
drop policy if exists emp_write on employments;
create policy emp_write on employments for all using (fn_has_perm(auth.uid(), 'emp.write'))
  with check (fn_has_perm(auth.uid(), 'emp.write'));

drop policy if exists roles_select on roles;
create policy roles_select on roles for select using (true);
drop policy if exists roles_write on roles;
create policy roles_write on roles for all using (fn_has_perm(auth.uid(), 'role.write'))
  with check (fn_has_perm(auth.uid(), 'role.write'));

drop policy if exists perms_select on permissions;
create policy perms_select on permissions for select using (true);
drop policy if exists perms_write on permissions;
create policy perms_write on permissions for all using (fn_has_perm(auth.uid(), 'sys.admin'))
  with check (fn_has_perm(auth.uid(), 'sys.admin'));

drop policy if exists rp_select on role_permissions;
create policy rp_select on role_permissions for select using (
  fn_has_perm(auth.uid(), 'role.read')
  or exists (select 1 from fn_my_perms(auth.uid()) f where f = role_permissions.perm_code)
);
drop policy if exists rp_write on role_permissions;
create policy rp_write on role_permissions for all using (fn_has_perm(auth.uid(), 'sys.admin'))
  with check (fn_has_perm(auth.uid(), 'sys.admin'));

drop policy if exists ur_select on user_roles;
create policy ur_select on user_roles for select using (
  user_id = auth.uid() or fn_has_perm(auth.uid(), 'role.read')
);
drop policy if exists ur_write on user_roles;
create policy ur_write on user_roles for all using (fn_has_perm(auth.uid(), 'role.write'))
  with check (fn_has_perm(auth.uid(), 'role.write'));

drop policy if exists audit_select on audit_logs;
create policy audit_select on audit_logs for select using (fn_has_perm(auth.uid(), 'audit.read'));

drop policy if exists atype_select on approval_types;
create policy atype_select on approval_types for select using (true);
drop policy if exists atype_write on approval_types;
create policy atype_write on approval_types for all using (fn_has_perm(auth.uid(), 'appr.manage'))
  with check (fn_has_perm(auth.uid(), 'appr.manage'));

drop policy if exists areq_select on approval_requests;
create policy areq_select on approval_requests for select using (fn_can_see_request(id));

drop policy if exists anode_select on approval_nodes;
create policy anode_select on approval_nodes for select using (
  exists (select 1 from approval_requests r where r.id = request_id and fn_can_see_request(r.id))
);

drop policy if exists atask_select on approval_tasks;
create policy atask_select on approval_tasks for select using (
  exists (select 1 from approval_requests r where r.id = request_id and fn_can_see_request(r.id))
);

drop policy if exists aact_select on approval_actions;
create policy aact_select on approval_actions for select using (
  exists (select 1 from approval_requests r where r.id = request_id and fn_can_see_request(r.id))
);

drop policy if exists acc_select on approval_ccs;
create policy acc_select on approval_ccs for select using (
  user_id = auth.uid()
  or exists (select 1 from approval_requests r where r.id = request_id and fn_can_see_request(r.id))
);
drop policy if exists acc_update on approval_ccs;
create policy acc_update on approval_ccs for update using (user_id = auth.uid());

drop policy if exists att_sel on attachments;
create policy att_sel on attachments for select using (fn_attachment_visible(id));
drop policy if exists att_del on attachments;
create policy att_del on attachments for delete using (
  uploaded_by = auth.uid() or fn_has_perm(auth.uid(), 'sys.admin')
);

drop policy if exists shift_sel on shift_types;
create policy shift_sel on shift_types for select using (true);
drop policy if exists shift_write on shift_types;
create policy shift_write on shift_types for all using (fn_has_perm(auth.uid(), 'att.admin'))
  with check (fn_has_perm(auth.uid(), 'att.admin'));

drop policy if exists agrp_sel on attendance_groups;
create policy agrp_sel on attendance_groups for select using (true);
drop policy if exists agrp_write on attendance_groups;
create policy agrp_write on attendance_groups for all using (fn_has_perm(auth.uid(), 'att.admin'))
  with check (fn_has_perm(auth.uid(), 'att.admin'));

drop policy if exists agrp_m_sel on attendance_group_members;
create policy agrp_m_sel on attendance_group_members for select using (true);
drop policy if exists agrp_m_write on attendance_group_members;
create policy agrp_m_write on attendance_group_members for all using (fn_has_perm(auth.uid(), 'att.admin'))
  with check (fn_has_perm(auth.uid(), 'att.admin'));

drop policy if exists sched_sel on schedules;
create policy sched_sel on schedules for select using (true);
drop policy if exists sched_write on schedules;
create policy sched_write on schedules for all using (fn_has_perm(auth.uid(), 'att.admin'))
  with check (fn_has_perm(auth.uid(), 'att.admin'));

drop policy if exists checkin_sel on checkins;
create policy checkin_sel on checkins for select using (
  user_id = auth.uid()
  or fn_has_perm(auth.uid(), 'att.admin')
  or exists (select 1 from fn_visible_user_ids(auth.uid(), 'att.dept.read') v where v = user_id)
);

drop policy if exists overr_sel on attendance_overrides;
create policy overr_sel on attendance_overrides for select using (
  user_id = auth.uid()
  or fn_has_perm(auth.uid(), 'att.admin')
  or exists (select 1 from fn_visible_user_ids(auth.uid(), 'att.dept.read') v where v = user_id)
);

drop policy if exists sitem_sel on salary_items;
create policy sitem_sel on salary_items for select using (fn_has_perm(auth.uid(), 'pay.admin'));
drop policy if exists sitem_write on salary_items;
create policy sitem_write on salary_items for all using (fn_has_perm(auth.uid(), 'pay.admin'))
  with check (fn_has_perm(auth.uid(), 'pay.admin'));

drop policy if exists esal_sel on employee_salaries;
create policy esal_sel on employee_salaries for select using (fn_has_perm(auth.uid(), 'pay.admin'));
drop policy if exists esal_write on employee_salaries;
create policy esal_write on employee_salaries for all using (fn_has_perm(auth.uid(), 'pay.admin'))
  with check (fn_has_perm(auth.uid(), 'pay.admin'));

drop policy if exists soc_sel on social_items;
create policy soc_sel on social_items for select using (fn_has_perm(auth.uid(), 'pay.admin'));
drop policy if exists soc_write on social_items;
create policy soc_write on social_items for all using (fn_has_perm(auth.uid(), 'pay.admin'))
  with check (fn_has_perm(auth.uid(), 'pay.admin'));

drop policy if exists tax_sel on tax_brackets;
create policy tax_sel on tax_brackets for select using (true);
drop policy if exists tax_write on tax_brackets;
create policy tax_write on tax_brackets for all using (fn_has_perm(auth.uid(), 'sys.admin'))
  with check (fn_has_perm(auth.uid(), 'sys.admin'));

drop policy if exists period_sel on payroll_periods;
create policy period_sel on payroll_periods for select using (
  fn_has_perm(auth.uid(), 'pay.admin')
  or exists (select 1 from payslips ps where ps.period_id = payroll_periods.id and ps.user_id = auth.uid())
);
drop policy if exists period_write on payroll_periods;
create policy period_write on payroll_periods for all using (fn_has_perm(auth.uid(), 'pay.admin'))
  with check (fn_has_perm(auth.uid(), 'pay.admin'));

drop policy if exists slip_sel on payslips;
create policy slip_sel on payslips for select using (
  user_id = auth.uid() or fn_has_perm(auth.uid(), 'pay.admin')
);

drop policy if exists jobs_sel on jobs;
create policy jobs_sel on jobs for select using (fn_has_perm(auth.uid(), 'recruit.read'));
drop policy if exists jobs_write on jobs;
create policy jobs_write on jobs for all using (fn_has_perm(auth.uid(), 'recruit.admin'))
  with check (fn_has_perm(auth.uid(), 'recruit.admin'));

drop policy if exists cand_sel on candidates;
create policy cand_sel on candidates for select using (fn_has_perm(auth.uid(), 'recruit.read'));
drop policy if exists cand_ins on candidates;
create policy cand_ins on candidates for insert with check (
  fn_has_perm(auth.uid(), 'recruit.admin') or owner_id = auth.uid()
);
drop policy if exists cand_upd on candidates;
create policy cand_upd on candidates for update using (
  fn_has_perm(auth.uid(), 'recruit.admin') or owner_id = auth.uid()
);
drop policy if exists cand_del on candidates;
create policy cand_del on candidates for delete using (fn_has_perm(auth.uid(), 'recruit.admin'));

drop policy if exists itv_sel on interviews;
create policy itv_sel on interviews for select using (fn_has_perm(auth.uid(), 'recruit.read'));
drop policy if exists itv_ins on interviews;
create policy itv_ins on interviews for insert with check (fn_has_perm(auth.uid(), 'recruit.admin'));
drop policy if exists itv_upd on interviews;
create policy itv_upd on interviews for update using (
  fn_has_perm(auth.uid(), 'recruit.admin') or auth.uid() = any(interviewer_ids)
);

drop policy if exists offer_sel on offers;
create policy offer_sel on offers for select using (fn_has_perm(auth.uid(), 'recruit.read'));
drop policy if exists offer_write on offers;
create policy offer_write on offers for all using (fn_has_perm(auth.uid(), 'recruit.admin'))
  with check (fn_has_perm(auth.uid(), 'recruit.admin'));

drop policy if exists cust_sel on customers;
create policy cust_sel on customers for select using (
  exists (select 1 from fn_visible_user_ids(auth.uid(), 'crm.read') v where v = owner_id)
);
drop policy if exists cust_ins on customers;
create policy cust_ins on customers for insert with check (
  fn_has_perm(auth.uid(), 'crm.write') and exists (
    select 1 from fn_visible_user_ids(auth.uid(), 'crm.read') v where v = owner_id
  )
);
drop policy if exists cust_upd on customers;
create policy cust_upd on customers for update using (
  fn_has_perm(auth.uid(), 'crm.write')
  and exists (select 1 from fn_visible_user_ids(auth.uid(), 'crm.read') v where v = owner_id)
);
drop policy if exists cust_del on customers;
create policy cust_del on customers for delete using (fn_has_perm(auth.uid(), 'crm.admin'));

-- CRM 子表统一按所属客户可见性判定
drop policy if exists crm_child_sel on contacts;
create policy crm_child_sel on contacts for select using (fn_crm_visible(customer_id));
drop policy if exists crm_child_ins on contacts;
create policy crm_child_ins on contacts for insert with check (fn_crm_visible(customer_id) and fn_has_perm(auth.uid(), 'crm.write'));
drop policy if exists crm_child_upd on contacts;
create policy crm_child_upd on contacts for update using (fn_crm_visible(customer_id) and fn_has_perm(auth.uid(), 'crm.write'));
drop policy if exists crm_child_del on contacts;
create policy crm_child_del on contacts for delete using (fn_crm_visible(customer_id) and fn_has_perm(auth.uid(), 'crm.admin'));

drop policy if exists crm_child_sel on follow_ups;
create policy crm_child_sel on follow_ups for select using (fn_crm_visible(customer_id));
drop policy if exists crm_child_ins on follow_ups;
create policy crm_child_ins on follow_ups for insert with check (fn_crm_visible(customer_id) and fn_has_perm(auth.uid(), 'crm.write'));
drop policy if exists crm_child_upd on follow_ups;
create policy crm_child_upd on follow_ups for update using (fn_crm_visible(customer_id) and fn_has_perm(auth.uid(), 'crm.write'));
drop policy if exists crm_child_del on follow_ups;
create policy crm_child_del on follow_ups for delete using (fn_crm_visible(customer_id) and fn_has_perm(auth.uid(), 'crm.admin'));

drop policy if exists crm_child_sel on opportunities;
create policy crm_child_sel on opportunities for select using (fn_crm_visible(customer_id));
drop policy if exists crm_child_ins on opportunities;
create policy crm_child_ins on opportunities for insert with check (fn_crm_visible(customer_id) and fn_has_perm(auth.uid(), 'crm.write'));
drop policy if exists crm_child_upd on opportunities;
create policy crm_child_upd on opportunities for update using (fn_crm_visible(customer_id) and fn_has_perm(auth.uid(), 'crm.write'));
drop policy if exists crm_child_del on opportunities;
create policy crm_child_del on opportunities for delete using (fn_crm_visible(customer_id) and fn_has_perm(auth.uid(), 'crm.admin'));

drop policy if exists crm_child_sel on contracts;
create policy crm_child_sel on contracts for select using (fn_crm_visible(customer_id));
drop policy if exists crm_child_ins on contracts;
create policy crm_child_ins on contracts for insert with check (fn_crm_visible(customer_id) and fn_has_perm(auth.uid(), 'crm.write'));
drop policy if exists crm_child_upd on contracts;
create policy crm_child_upd on contracts for update using (fn_crm_visible(customer_id) and fn_has_perm(auth.uid(), 'crm.write'));
drop policy if exists crm_child_del on contracts;
create policy crm_child_del on contracts for delete using (fn_crm_visible(customer_id) and fn_has_perm(auth.uid(), 'crm.admin'));

drop policy if exists crm_child_sel on payment_plans;
create policy crm_child_sel on payment_plans for select using (fn_crm_visible(customer_id));
drop policy if exists crm_child_ins on payment_plans;
create policy crm_child_ins on payment_plans for insert with check (fn_crm_visible(customer_id) and fn_has_perm(auth.uid(), 'crm.write'));
drop policy if exists crm_child_upd on payment_plans;
create policy crm_child_upd on payment_plans for update using (fn_crm_visible(customer_id) and fn_has_perm(auth.uid(), 'crm.write'));
drop policy if exists crm_child_del on payment_plans;
create policy crm_child_del on payment_plans for delete using (fn_crm_visible(customer_id) and fn_has_perm(auth.uid(), 'crm.admin'));

drop policy if exists proj_sel on projects;
create policy proj_sel on projects for select using (fn_proj_visible(id));
drop policy if exists proj_write on projects;
create policy proj_write on projects for all using (
  fn_has_perm(auth.uid(), 'proj.admin')
  or (fn_has_perm(auth.uid(), 'proj.write') and (owner_id = auth.uid() or fn_perm_scope(auth.uid(), 'proj.read') = 'all'))
) with check (
  fn_has_perm(auth.uid(), 'proj.admin')
  or (fn_has_perm(auth.uid(), 'proj.write') and (owner_id = auth.uid() or fn_perm_scope(auth.uid(), 'proj.read') = 'all'))
);

drop policy if exists pm_sel on project_members;
create policy pm_sel on project_members for select using (fn_proj_visible(project_id));
drop policy if exists pm_write on project_members;
create policy pm_write on project_members for all using (
  fn_has_perm(auth.uid(), 'proj.admin')
  or exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid())
) with check (
  fn_has_perm(auth.uid(), 'proj.admin')
  or exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid())
);

drop policy if exists mile_sel on milestones;
create policy mile_sel on milestones for select using (fn_proj_visible(project_id));
drop policy if exists mile_write on milestones;
create policy mile_write on milestones for all using (
  fn_has_perm(auth.uid(), 'proj.admin')
  or exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid())
) with check (
  fn_has_perm(auth.uid(), 'proj.admin')
  or exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid())
);

drop policy if exists task_sel on tasks;
create policy task_sel on tasks for select using (fn_proj_visible(project_id));
drop policy if exists task_ins on tasks;
create policy task_ins on tasks for insert with check (
  fn_proj_visible(project_id) and (
    fn_has_perm(auth.uid(), 'proj.admin')
    or fn_has_perm(auth.uid(), 'proj.write')
    or exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid())
  )
);
drop policy if exists task_upd on tasks;
create policy task_upd on tasks for update using (
  fn_proj_visible(project_id) and (
    fn_has_perm(auth.uid(), 'proj.admin')
    or assignee_id = auth.uid()
    or reporter_id = auth.uid()
    or exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid())
  )
);
drop policy if exists task_del on tasks;
create policy task_del on tasks for delete using (
  fn_has_perm(auth.uid(), 'proj.admin')
  or exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid())
);

drop policy if exists ts_sel on timesheets;
create policy ts_sel on timesheets for select using (
  user_id = auth.uid()
  or fn_has_perm(auth.uid(), 'proj.admin')
  or exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid())
);
drop policy if exists ts_ins on timesheets;
create policy ts_ins on timesheets for insert with check (
  user_id = auth.uid() and fn_has_perm(auth.uid(), 'timesheet.self')
);
drop policy if exists ts_upd on timesheets;
create policy ts_upd on timesheets for update using (user_id = auth.uid());
drop policy if exists ts_del on timesheets;
create policy ts_del on timesheets for delete using (user_id = auth.uid());

drop policy if exists asset_sel on assets;
create policy asset_sel on assets for select using (fn_has_perm(auth.uid(), 'asset.read'));
drop policy if exists asset_write on assets;
create policy asset_write on assets for all using (fn_has_perm(auth.uid(), 'asset.admin'))
  with check (fn_has_perm(auth.uid(), 'asset.admin'));

drop policy if exists arec_sel on asset_records;
create policy arec_sel on asset_records for select using (fn_has_perm(auth.uid(), 'asset.read'));

drop policy if exists sup_sel on supplies;
create policy sup_sel on supplies for select using (fn_has_perm(auth.uid(), 'supply.read'));
drop policy if exists sup_write on supplies;
create policy sup_write on supplies for all using (fn_has_perm(auth.uid(), 'supply.admin'))
  with check (fn_has_perm(auth.uid(), 'supply.admin'));

drop policy if exists supr_sel on supply_records;
create policy supr_sel on supply_records for select using (
  fn_has_perm(auth.uid(), 'supply.admin')
  or user_id = auth.uid()
  or fn_has_perm(auth.uid(), 'supply.read')
);

drop policy if exists po_sel on purchase_orders;
create policy po_sel on purchase_orders for select using (
  fn_has_perm(auth.uid(), 'supply.admin') or fn_has_perm(auth.uid(), 'appr.manage')
);
drop policy if exists po_upd on purchase_orders;
create policy po_upd on purchase_orders for update using (fn_has_perm(auth.uid(), 'supply.admin'));

drop policy if exists room_sel on meeting_rooms;
create policy room_sel on meeting_rooms for select using (true);
drop policy if exists room_write on meeting_rooms;
create policy room_write on meeting_rooms for all using (fn_has_perm(auth.uid(), 'asset.admin'))
  with check (fn_has_perm(auth.uid(), 'asset.admin'));

drop policy if exists book_sel on room_bookings;
drop policy if exists book_sel on room_bookings;
create policy book_sel on room_bookings for select using (true);

drop policy if exists book_upd on room_bookings;
create policy book_upd on room_bookings for update using (
  user_id = auth.uid() or fn_has_perm(auth.uid(), 'asset.admin')
);

drop policy if exists ann_sel on announcements;
create policy ann_sel on announcements for select using (fn_ann_visible(id));
drop policy if exists ann_write on announcements;
create policy ann_write on announcements for all using (fn_has_perm(auth.uid(), 'ann.admin'))
  with check (fn_has_perm(auth.uid(), 'ann.admin'));

drop policy if exists aread_sel on announcement_reads;
create policy aread_sel on announcement_reads for select using (
  user_id = auth.uid() or fn_has_perm(auth.uid(), 'ann.admin')
);
drop policy if exists aread_ins on announcement_reads;
create policy aread_ins on announcement_reads for insert with check (user_id = auth.uid());

drop policy if exists kbcat_sel on kb_categories;
create policy kbcat_sel on kb_categories for select using (true);
drop policy if exists kbcat_write on kb_categories;
create policy kbcat_write on kb_categories for all using (fn_has_perm(auth.uid(), 'kb.admin'))
  with check (fn_has_perm(auth.uid(), 'kb.admin'));

drop policy if exists kb_sel on kb_articles;
create policy kb_sel on kb_articles for select using (
  fn_has_perm(auth.uid(), 'kb.admin')
  or created_by = auth.uid()
  or status = 'published'
);
drop policy if exists kb_ins on kb_articles;
create policy kb_ins on kb_articles for insert with check (
  created_by = auth.uid() and fn_has_perm(auth.uid(), 'kb.read')
);
drop policy if exists kb_upd on kb_articles;
create policy kb_upd on kb_articles for update using (
  fn_has_perm(auth.uid(), 'kb.admin') or created_by = auth.uid()
);
drop policy if exists kb_del on kb_articles;
create policy kb_del on kb_articles for delete using (fn_has_perm(auth.uid(), 'kb.admin'));

drop policy if exists kbv_sel on kb_versions;
create policy kbv_sel on kb_versions for select using (
  exists (
    select 1 from kb_articles a where a.id = article_id
      and (fn_has_perm(auth.uid(), 'kb.admin') or a.created_by = auth.uid() or a.status = 'published')
  )
);

drop policy if exists dict_sel on dicts;
create policy dict_sel on dicts for select using (true);
drop policy if exists dict_write on dicts;
create policy dict_write on dicts for all using (fn_has_perm(auth.uid(), 'sys.admin'))
  with check (fn_has_perm(auth.uid(), 'sys.admin'));

drop policy if exists dicti_sel on dict_items;
create policy dicti_sel on dict_items for select using (true);
drop policy if exists dicti_write on dict_items;
create policy dicti_write on dict_items for all using (fn_has_perm(auth.uid(), 'sys.admin'))
  with check (fn_has_perm(auth.uid(), 'sys.admin'));

drop policy if exists param_sel on system_params;
create policy param_sel on system_params for select using (true);
drop policy if exists param_write on system_params;
create policy param_write on system_params for all using (fn_has_perm(auth.uid(), 'sys.admin'))
  with check (fn_has_perm(auth.uid(), 'sys.admin'));

drop policy if exists notif_sel on notifications;
create policy notif_sel on notifications for select using (user_id = auth.uid());
drop policy if exists notif_upd on notifications;
create policy notif_upd on notifications for update using (user_id = auth.uid());

-- ================= Storage =================
insert into storage.buckets (id, name, public)
values ('attachments','attachments', false), ('resumes','resumes', false)
on conflict (id) do nothing;

drop policy if exists ems_storage_ins on storage.objects;
create policy ems_storage_ins on storage.objects for insert to authenticated with check (
  bucket_id in ('attachments','resumes')
  and (storage.foldername(name))[1] = 'u'
  and (storage.foldername(name))[2] = auth.uid()::text
);

drop policy if exists ems_storage_sel on storage.objects;
create policy ems_storage_sel on storage.objects for select to authenticated using (
  bucket_id in ('attachments','resumes')
  and (storage.foldername(name))[1] = 'u'
  and (storage.foldername(name))[2] = auth.uid()::text
);

drop policy if exists ems_storage_del on storage.objects;
create policy ems_storage_del on storage.objects for delete to authenticated using (
  bucket_id in ('attachments','resumes')
  and (storage.foldername(name))[1] = 'u'
  and (storage.foldername(name))[2] = auth.uid()::text
);
