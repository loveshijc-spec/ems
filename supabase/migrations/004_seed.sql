-- 004_seed.sql — 演示公司 + 7账号 + 权限矩阵 + 审批模板 + 演示业务数据
-- 幂等：公司已存在则整体跳过；auth.users 插入逐个容错（若被拒走 UI 建号备用路线）
-- 演示密码（全部账号）：Ems@2026!demo
do $$
declare
  v_pwd text := 'Ems@2026!demo';
  v_company uuid := 'c0000000-0000-0000-0000-000000000001';
  r record;
  v_req uuid;
  v_o1 uuid := '20000000-0000-0000-0000-000000000001';
  v_o2 uuid := '20000000-0000-0000-0000-000000000002';
  v_o3 uuid := '20000000-0000-0000-0000-000000000003';
  v_o4 uuid := '20000000-0000-0000-0000-000000000004';
  v_o5 uuid := '20000000-0000-0000-0000-000000000005';
  u_admin uuid := '11111111-1111-1111-1111-111111111101';
  u_hr    uuid := '11111111-1111-1111-1111-111111111102';
  u_ms    uuid := '11111111-1111-1111-1111-111111111103';
  u_md    uuid := '11111111-1111-1111-1111-111111111104';
  u_es    uuid := '11111111-1111-1111-1111-111111111105';
  u_ed    uuid := '11111111-1111-1111-1111-111111111106';
  u_ef    uuid := '11111111-1111-1111-1111-111111111107';
  v_d date; v_i int; v_in time; v_out time;
begin
  if exists (select 1 from companies where id = v_company) then
    raise notice 'seed already applied, skip';
    return;
  end if;

  -- ===== 公司 / 组织 / 岗位 =====
  insert into companies (id, name, short_name, status) values (v_company, '演示科技有限公司', '演示科技', 'active');
  insert into org_units (id, company_id, name, parent_id, leader_id, sort) values
    (v_o1, v_company, '总经办', null, null, 0),
    (v_o2, v_company, '销售部', v_o1, u_ms, 1),
    (v_o3, v_company, '研发部', v_o1, u_md, 2),
    (v_o4, v_company, '财务部', v_o1, null, 3),
    (v_o5, v_company, '人事行政部', v_o1, u_hr, 4);
  insert into positions (id, company_id, name, level) values
    ('21000000-0000-0000-0000-000000000001', v_company, '总经理', 1),
    ('21000000-0000-0000-0000-000000000002', v_company, '销售主管', 4),
    ('21000000-0000-0000-0000-000000000003', v_company, '销售专员', 5),
    ('21000000-0000-0000-0000-000000000004', v_company, '研发主管', 4),
    ('21000000-0000-0000-0000-000000000005', v_company, '研发工程师', 5),
    ('21000000-0000-0000-0000-000000000006', v_company, '人事经理', 4),
    ('21000000-0000-0000-0000-000000000007', v_company, '财务专员', 5);

  -- ===== 权限点 / 角色 =====
  insert into permissions (code, name, module, sort) values
    ('org.read','组织架构查看','组织',10), ('org.write','组织维护','组织',11),
    ('emp.read','员工信息查看','员工',20), ('emp.write','员工信息维护','员工',21),
    ('appr.submit','提交审批','审批',30), ('appr.approve','审批处理','审批',31),
    ('att.self','我的考勤','考勤',40), ('att.dept.read','部门考勤查看','考勤',41), ('att.admin','考勤管理','考勤',42),
    ('pay.self','我的薪资','薪资',50), ('pay.admin','薪资管理','薪资',51),
    ('recruit.read','招聘查看','招聘',60), ('recruit.admin','招聘管理','招聘',61),
    ('crm.read','客户查看','客户',70), ('crm.write','客户编辑','客户',71), ('crm.admin','客户管理','客户',72),
    ('proj.read','项目查看','项目',80), ('proj.write','项目编辑','项目',81), ('proj.admin','项目管理','项目',82),
    ('asset.read','资产查看','行政',90), ('asset.admin','资产管理','行政',91),
    ('supply.read','办公用品领用','行政',92), ('supply.admin','办公用品管理','行政',93),
    ('ann.read','公告阅读','内容',100), ('ann.admin','公告管理','内容',101),
    ('kb.read','知识库阅读','内容',102), ('kb.write','知识库撰写','内容',103), ('kb.admin','知识库管理','内容',104),
    ('room.read','会议室查看','行政',110), ('room.book','会议室预订','行政',111),
    ('timesheet.self','工时填报','项目',120),
    ('dash.admin','管理看板','系统',130),
    ('sys.read','系统设置查看','系统',140), ('sys.admin','系统管理','系统',141),
    ('role.read','角色查看','系统',150), ('role.write','角色维护','系统',151),
    ('audit.read','审计日志查看','系统',160);

  insert into roles (code, company_id, name, is_system, remark) values
    ('super_admin', v_company, '超级管理员', true, '系统全部权限，含角色与系统配置'),
    ('company_admin', v_company, '公司管理员', true, '公司日常管理'),
    ('dept_manager', v_company, '部门主管', true, '本部门人员与业务数据'),
    ('employee', v_company, '普通员工', true, '个人自助功能');

  insert into role_permissions (role_code, perm_code)
  select 'super_admin', code from permissions;
  insert into role_permissions (role_code, perm_code)
  select 'company_admin', code from permissions where code <> 'sys.admin';
  insert into role_permissions (role_code, perm_code) values
    ('dept_manager','org.read'),('dept_manager','emp.read'),('dept_manager','appr.submit'),
    ('dept_manager','appr.approve'),('dept_manager','att.self'),('dept_manager','att.dept.read'),
    ('dept_manager','pay.self'),('dept_manager','recruit.read'),('dept_manager','crm.read'),
    ('dept_manager','crm.write'),('dept_manager','proj.read'),('dept_manager','proj.write'),
    ('dept_manager','asset.read'),('dept_manager','supply.read'),('dept_manager','ann.read'),
    ('dept_manager','kb.read'),('dept_manager','kb.write'),('dept_manager','room.read'),
    ('dept_manager','room.book'),('dept_manager','timesheet.self');
  insert into role_permissions (role_code, perm_code) values
    ('employee','appr.submit'),('employee','att.self'),('employee','pay.self'),
    ('employee','proj.read'),('employee','asset.read'),('employee','supply.read'),
    ('employee','ann.read'),('employee','kb.read'),('employee','room.read'),
    ('employee','room.book'),('employee','timesheet.self');

  -- ===== 演示账号 =====
  create temp table tmp_users on commit drop as
  select * from (values
    ('admin@demo.ems',      u_admin, '林正洋', '13800000001', '总经办',   '总经理',   null::uuid,  date '2023-01-05'),
    ('hr@demo.ems',         u_hr,    '王慧敏', '13800000002', '人事行政部','人事经理', u_admin,     date '2023-03-12'),
    ('mgr-sales@demo.ems',  u_ms,    '赵启铭', '13800000003', '销售部',   '销售主管', u_admin,     date '2023-06-01'),
    ('mgr-dev@demo.ems',    u_md,    '钱维实', '13800000004', '研发部',   '研发主管', u_admin,     date '2023-05-20'),
    ('emp-sales@demo.ems',  u_es,    '孙一诺', '13800000005', '销售部',   '销售专员', u_ms,        date '2024-02-18'),
    ('emp-dev@demo.ems',    u_ed,    '李书航', '13800000006', '研发部',   '研发工程师', u_md,      date '2024-07-01'),
    ('emp-fin@demo.ems',    u_ef,    '周晓棠', '13800000007', '财务部',   '财务专员', u_hr,        date '2024-04-08')
  ) t(email, id, full_name, phone, dept_name, pos_name, mgr_id, hired);

  for r in select * from tmp_users loop
    begin
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
        email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change_token_new, email_change)
      values ('00000000-0000-0000-0000-000000000000', r.id, 'authenticated', 'authenticated',
        r.email, crypt(v_pwd, gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb,
        jsonb_build_object('full_name', r.full_name), now(), now(), '', '', '', '');
      insert into auth.identities (id, user_id, provider_id, provider_name, provider,
        identity_data, last_sign_in_at, created_at, updated_at, email)
      values (gen_random_uuid(), r.id, 'email', 'email', 'email',
        jsonb_build_object('sub', r.id::text, 'email', r.email), now(), now(), now(), r.email);
    exception when others then
      raise notice 'auth insert skipped for %: %（备用路线：后台 UI 建号）', r.email, sqlerrm;
    end;
  end loop;

  insert into profiles (id, company_id, email, full_name, phone, dept_id, position_id, manager_id, hired_at, is_active)
  select r.id, v_company, r.email, r.full_name, r.phone, o.id, p.id, r.mgr_id, r.hired, true
  from tmp_users r
  join org_units o on o.company_id = v_company and o.name = r.dept_name
  join positions p on p.company_id = v_company and p.name = r.pos_name
  on conflict (id) do nothing;

  insert into employments (company_id, user_id, dept_id, position_id, start_date)
  select v_company, r.id, o.id, p.id, r.hired
  from tmp_users r
  join org_units o on o.company_id = v_company and o.name = r.dept_name
  join positions p on p.company_id = v_company and p.name = r.pos_name;

  insert into user_roles (company_id, user_id, role_code, scope, dept_id) values
    (v_company, u_admin, 'super_admin', 'all', null),
    (v_company, u_admin, 'company_admin', 'all', null),
    (v_company, u_hr, 'company_admin', 'all', null),
    (v_company, u_ms, 'dept_manager', 'dept', v_o2),
    (v_company, u_md, 'dept_manager', 'dept', v_o3),
    (v_company, u_es, 'employee', 'self', null),
    (v_company, u_ed, 'employee', 'self', null),
    (v_company, u_ef, 'employee', 'self', null);

  -- ===== 字典 =====
  insert into dicts (id, company_id, code, name) values
    ('22000000-0000-0000-0000-000000000001', v_company, 'leave_type', '请假类型'),
    ('22000000-0000-0000-0000-000000000002', v_company, 'expense_category', '费用类别'),
    ('22000000-0000-0000-0000-000000000003', v_company, 'asset_category', '资产类别');
  insert into dict_items (company_id, dict_code, value, label, sort) values
    (v_company,'leave_type','事假','事假',1),
    (v_company,'leave_type','病假','病假',2),
    (v_company,'leave_type','年假','年假',3),
    (v_company,'leave_type','调休','调休',4),
    (v_company,'leave_type','其他','其他',5),
    (v_company,'expense_category','差旅费','差旅费',1),
    (v_company,'expense_category','交通费','交通费',2),
    (v_company,'expense_category','餐饮费','餐饮费',3),
    (v_company,'expense_category','办公用品','办公用品',4),
    (v_company,'expense_category','其他','其他',5),
    (v_company,'asset_category','电脑','电脑设备',1),
    (v_company,'asset_category','家具','办公家具',2),
    (v_company,'asset_category','其他','其他',3);

  -- ===== 薪资基础 =====
  insert into salary_items (company_id, code, name, kind, default_amount, taxable, active) values
    (v_company,'base','基本工资','earning',0,true,true),
    (v_company,'post','岗位津贴','earning',0,true,true),
    (v_company,'transport','交通补贴','earning',200,true,true),
    (v_company,'meal','餐补','earning',300,true,true),
    (v_company,'overtime_hourly','加班时薪（0=按基本工资折算）','earning',0,false,true);
  insert into social_items (company_id, code, name, personal_rate, company_rate, base_floor, base_cap, active) values
    (v_company,'pension','养老保险',0.08,0.16,0,0,true),
    (v_company,'medical','医疗保险',0.02,0.10,0,0,true),
    (v_company,'unemployment','失业保险',0.005,0.005,0,0,true),
    (v_company,'housing','住房公积金',0.07,0.07,0,0,true);
  insert into tax_brackets (level, floor, ceiling, rate, quick_deduction, note) values
    (1,0,36000,0.03,0,'年度累计不超过3.6万'),
    (2,36000,144000,0.10,2520,null),
    (3,144000,300000,0.20,16920,null),
    (4,300000,420000,0.25,31920,null),
    (5,420000,660000,0.30,52920,null),
    (6,660000,960000,0.35,85920,null),
    (7,960000,null,0.45,181920,null);
  insert into employee_salaries (company_id, user_id, item_code, amount, effective_from)
  select v_company, u, c, a, date '2025-01-01' from (values
    (u_admin,'base',30000::numeric),(u_admin,'transport',200),(u_admin,'meal',300),
    (u_hr,'base',15000),(u_hr,'post',2000),(u_hr,'transport',200),(u_hr,'meal',300),
    (u_ms,'base',18000),(u_ms,'post',3000),(u_ms,'transport',200),(u_ms,'meal',300),
    (u_md,'base',22000),(u_md,'post',4000),(u_md,'transport',200),(u_md,'meal',300),
    (u_es,'base',9000),(u_es,'post',500),(u_es,'transport',200),(u_es,'meal',300),
    (u_ed,'base',15000),(u_ed,'post',1000),(u_ed,'transport',200),(u_ed,'meal',300),
    (u_ef,'base',11000),(u_ef,'post',500),(u_ef,'transport',200),(u_ef,'meal',300)
  ) t(u, c, a);

  -- ===== 考勤基础 =====
  insert into shift_types (id, company_id, name, start_time, end_time, grace_minutes) values
    ('23000000-0000-0000-0000-000000000001', v_company, '标准班', time '09:00', time '18:00', 10);
  insert into attendance_groups (id, company_id, name, shift_id, workdays) values
    ('24000000-0000-0000-0000-000000000001', v_company, '默认考勤组', '23000000-0000-0000-0000-000000000001', array[1,2,3,4,5]);
  insert into attendance_group_members (company_id, group_id, user_id)
  select v_company, '24000000-0000-0000-0000-000000000001', r.id from tmp_users r;

  -- ===== 审批类型（code 为主键） =====
  insert into approval_types (company_id, code, name, icon, form_schema, node_template, active, sort) values
    (v_company, 'leave', '请假申请', '🌴',
     $j$[{"key":"leave_type","label":"请假类型","type":"select","required":true,"options":[{"label":"事假","value":"事假"},{"label":"病假","value":"病假"},{"label":"年假","value":"年假"},{"label":"调休","value":"调休"},{"label":"其他","value":"其他"}]},{"key":"start_at","label":"开始时间","type":"datetime","required":true},{"key":"end_at","label":"结束时间","type":"datetime","required":true},{"key":"duration_days","label":"时长(天)","type":"number","required":true},{"key":"reason","label":"事由","type":"textarea","required":true}]$j$::jsonb,
     $j$[{"name":"直属主管审批","sign":"any","assignee":{"type":"manager"}}]$j$::jsonb, true, 1),
    (v_company, 'overtime', '加班申请', '🌙',
     $j$[{"key":"start_at","label":"开始时间","type":"datetime","required":true},{"key":"end_at","label":"结束时间","type":"datetime","required":true},{"key":"hours","label":"加班时长(小时)","type":"number","required":true},{"key":"reason","label":"事由","type":"textarea","required":true}]$j$::jsonb,
     $j$[{"name":"直属主管审批","sign":"any","assignee":{"type":"manager"}}]$j$::jsonb, true, 2),
    (v_company, 'expense', '费用报销', '💰',
     $j$[{"key":"category","label":"费用类别","type":"select","required":true,"options":[{"label":"差旅费","value":"差旅费"},{"label":"交通费","value":"交通费"},{"label":"餐饮费","value":"餐饮费"},{"label":"办公用品","value":"办公用品"},{"label":"其他","value":"其他"}]},{"key":"amount","label":"金额(元)","type":"number","required":true},{"key":"occurred_at","label":"发生日期","type":"date","required":true},{"key":"reason","label":"事由","type":"textarea","required":true}]$j$::jsonb,
     $j$[{"name":"直属主管审批","sign":"any","assignee":{"type":"manager"}},{"name":"公司管理员审批","sign":"any","assignee":{"type":"role","value":"company_admin"}}]$j$::jsonb, true, 3),
    (v_company, 'purchase', '采购申请', '🛒',
     $j$[{"key":"item","label":"采购物品","type":"text","required":true},{"key":"spec","label":"规格说明","type":"text"},{"key":"qty","label":"数量","type":"number","required":true},{"key":"budget","label":"预算(元)","type":"number","required":true},{"key":"reason","label":"采购原因","type":"textarea","required":true}]$j$::jsonb,
     $j$[{"name":"直属主管审批","sign":"any","assignee":{"type":"manager"}},{"name":"公司管理员审批","sign":"any","assignee":{"type":"role","value":"company_admin"}}]$j$::jsonb, true, 4),
    (v_company, 'attendance_adjustment', '考勤补卡', '⏰',
     $j$[{"key":"work_date","label":"补卡日期","type":"date","required":true},{"key":"check_type","label":"补卡类型","type":"select","required":true,"options":[{"label":"上班卡","value":"check_in"},{"label":"下班卡","value":"check_out"}]},{"key":"time","label":"实际时间","type":"datetime","required":true},{"key":"reason","label":"原因","type":"textarea","required":true}]$j$::jsonb,
     $j$[{"name":"直属主管审批","sign":"any","assignee":{"type":"manager"}}]$j$::jsonb, true, 5),
    (v_company, 'asset_scrap', '资产报废', '🗑️',
     $j$[{"key":"asset_id","label":"选择资产","type":"asset","required":true},{"key":"reason","label":"报废原因","type":"textarea","required":true}]$j$::jsonb,
     $j$[{"name":"公司管理员审批","sign":"any","assignee":{"type":"role","value":"company_admin"}}]$j$::jsonb, true, 6),
    (v_company, 'offer', 'Offer审批', '📝',
     $j$[{"key":"candidate_name","label":"候选人","type":"text","required":true},{"key":"position","label":"入职岗位","type":"text","required":true},{"key":"salary_monthly","label":"月薪(元)","type":"number","required":true},{"key":"start_date","label":"预计入职","type":"date","required":true},{"key":"dept","label":"入职部门","type":"select","required":true,"options":[{"label":"销售部","value":"销售部"},{"label":"研发部","value":"研发部"},{"label":"财务部","value":"财务部"},{"label":"人事行政部","value":"人事行政部"}]}]$j$::jsonb,
     $j$[{"name":"部门负责人审批","sign":"any","assignee":{"type":"dept_leader"}},{"name":"公司管理员审批","sign":"any","assignee":{"type":"role","value":"company_admin"}}]$j$::jsonb, true, 7);

  -- ===== 历史考勤（近9个工作日） =====
  for v_i in 1..9 loop
    v_d := current_date - v_i;
    if extract(isodow from v_d)::int < 6 then
      v_in  := time '09:00' + make_interval(mins => (v_i % 4));
      v_out := time '18:00' + make_interval(mins => (v_i * 2) % 20);
      insert into checkins (company_id, user_id, work_date, check_in, check_out, in_status, out_status) values
        (v_company, u_es, v_d, v_d + v_in, v_d + v_out,
         case when (v_i % 4) >= 3 then 'late' else 'normal' end, 'normal'),
        (v_company, u_ed, v_d, v_d + time '08:55', v_d + v_out, 'normal', 'normal')
        on conflict (user_id, work_date) do nothing;
    end if;
  end loop;
  insert into checkins (company_id, user_id, work_date, check_in, in_status)
  values (v_company, u_es, current_date, current_date + time '08:58', 'normal')
  on conflict (user_id, work_date) do nothing;

  insert into attendance_overrides (company_id, user_id, work_date, field, value, reason, source, created_by) values
    (v_company, u_ed, current_date - 5, 'overtime', '3', '版本发布联调', 'admin', u_ed),
    (v_company, u_es, current_date - 6, 'leave', '病假', '感冒就医', 'admin', u_es);

  -- ===== CRM =====
  insert into customers (id, company_id, name, industry, source, status, owner_id, remark) values
    ('50000000-0000-0000-0000-000000000001', v_company, '华信集团', '制造业', '展会', 'active', u_es, '重点客户'),
    ('50000000-0000-0000-0000-000000000002', v_company, '蓝海传媒', '传媒', '转介绍', 'active', u_es, null),
    ('50000000-0000-0000-0000-000000000003', v_company, '星辰制造', '制造业', '官网', 'active', u_ms, '已签约'),
    ('50000000-0000-0000-0000-000000000004', v_company, '云启科技', '互联网', ' cold call', 'inactive', u_es, null);
  insert into contacts (id, company_id, customer_id, name, title, phone, email) values
    ('50100000-0000-0000-0000-000000000001', v_company,'50000000-0000-0000-0000-000000000001','吴总','采购总监','13900000001','wu@huaxin.com'),
    ('50100000-0000-0000-0000-000000000002', v_company,'50000000-0000-0000-0000-000000000001','刘经理','IT经理','13900000002','liu@huaxin.com'),
    ('50100000-0000-0000-0000-000000000003', v_company,'50000000-0000-0000-0000-000000000002','陈主编','市场负责人','13900000003',null),
    ('50100000-0000-0000-0000-000000000004', v_company,'50000000-0000-0000-0000-000000000003','马厂长','厂长','13900000004',null),
    ('50100000-0000-0000-0000-000000000005', v_company,'50000000-0000-0000-0000-000000000004','何CTO','CTO','13900000005','he@yunqi.com');
  insert into follow_ups (company_id, customer_id, user_id, content, method, next_at) values
    (v_company,'50000000-0000-0000-0000-000000000001', u_es, '沟通ERP二期需求，约下周演示', 'call', now() + interval '4 day'),
    (v_company,'50000000-0000-0000-0000-000000000002', u_es, '确认Q1投放预算方向', 'visit', null),
    (v_company,'50000000-0000-0000-0000-000000000003', u_ms, '催收尾款，承诺月底前支付', 'call', now() + interval '7 day'),
    (v_company,'50000000-0000-0000-0000-000000000004', u_es, '发送数据平台方案书', 'email', null);
  insert into opportunities (id, company_id, customer_id, title, amount, stage, expected_date, owner_id) values
    ('51000000-0000-0000-0000-000000000001', v_company,'50000000-0000-0000-0000-000000000001','华信-ERP二期',800000,'negotiation', current_date + 30, u_es),
    ('51000000-0000-0000-0000-000000000002', v_company,'50000000-0000-0000-0000-000000000002','蓝海-Q1广告投放',300000,'proposal', current_date + 20, u_es),
    ('51000000-0000-0000-0000-000000000003', v_company,'50000000-0000-0000-0000-000000000003','星辰-MES系统',1200000,'won', current_date - 20, u_ms),
    ('51000000-0000-0000-0000-000000000004', v_company,'50000000-0000-0000-0000-000000000004','云启-数据平台',450000,'lost', current_date - 10, u_es),
    ('51000000-0000-0000-0000-000000000005', v_company,'50000000-0000-0000-0000-000000000001','华信-运维续约',150000,'prospecting', current_date + 60, u_es);
  insert into contracts (id, company_id, customer_id, opportunity_id, title, amount, sign_date, status, owner_id) values
    ('52000000-0000-0000-0000-000000000001', v_company,'50000000-0000-0000-0000-000000000003','51000000-0000-0000-0000-000000000003','星辰-MES系统合同',1200000, current_date - 25, 'active', u_ms),
    ('52000000-0000-0000-0000-000000000002', v_company,'50000000-0000-0000-0000-000000000001',null,'华信-ERP一期合同',600000, current_date - 300, 'active', u_es);
  insert into payment_plans (id, company_id, contract_id, customer_id, due_date, amount, status, paid_at) values
    ('52500000-0000-0000-0000-000000000001', v_company,'52000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000003', current_date - 25, 480000, 'paid', current_date - 20),
    ('52500000-0000-0000-0000-000000000002', v_company,'52000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000003', current_date + 5, 360000, 'pending', null),
    ('52500000-0000-0000-0000-000000000003', v_company,'52000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000003', current_date + 65, 360000, 'pending', null),
    ('52500000-0000-0000-0000-0000-000000000004', v_company,'52000000-0000-0000-0000-000000000002','50000000-0000-0000-0000-000000000001', current_date - 290, 360000, 'paid', current_date - 285),
    ('52500000-0000-0000-0000-000000000005', v_company,'52000000-0000-0000-0000-000000000002','50000000-0000-0000-0000-000000000001', current_date - 20, 240000, 'paid', current_date - 15);

  -- ===== 招聘 =====
  insert into jobs (id, company_id, title, dept_id, headcount, status, requirements, created_by) values
    ('53000000-0000-0000-0000-000000000001', v_company,'高级销售代表', v_o2, 2, 'open', '3年以上ToB销售经验', u_hr),
    ('53000000-0000-0000-0000-000000000002', v_company,'前端工程师', v_o3, 1, 'open', 'React/Next.js 经验优先', u_hr);
  insert into candidates (id, company_id, job_id, name, phone, email, source, stage, owner_id) values
    ('54000000-0000-0000-0000-000000000001', v_company,'53000000-0000-0000-0000-000000000001','郑毅','13910000001','zheng@ex.com','内推','interview', u_hr),
    ('54000000-0000-0000-0000-000000000002', v_company,'53000000-0000-0000-0000-000000000001','冯瑶','13910000002',null,'BOSS直聘','new', u_hr),
    ('54000000-0000-0000-0000-000000000003', v_company,'53000000-0000-0000-0000-000000000002','许诚','13910000003','xu@ex.com','猎头','offer', u_hr);
  insert into interviews (company_id, candidate_id, scheduled_at, interviewer_ids, mode, result) values
    (v_company,'54000000-0000-0000-0000-000000000001', now() + interval '2 day', array[u_ms]::uuid[], 'onsite', 'pending');
  insert into offers (company_id, candidate_id, position_name, dept_id, salary_monthly, start_date, status)
  values (v_company,'54000000-0000-0000-0000-000000000003','前端工程师', v_o3, 18000, current_date + 20, 'draft');

  -- ===== 项目 =====
  insert into projects (id, company_id, name, code, owner_id, status, start_date, end_date, remark) values
    ('60000000-0000-0000-0000-000000000001', v_company,'核心系统重构','PRJ-2026-01', u_md,'active', current_date - 30, current_date + 90,'老系统迁移与服务化改造'),
    ('60000000-0000-0000-0000-000000000002', v_company,'客户回款冲刺','PRJ-2026-02', u_ms,'active', current_date - 15, current_date + 45,'应收账款清收专项');
  insert into project_members (company_id, project_id, user_id, role_in_project) values
    (v_company,'60000000-0000-0000-0000-000000000001', u_md,'负责人'),
    (v_company,'60000000-0000-0000-0000-000000000001', u_ed,'开发'),
    (v_company,'60000000-0000-0000-0000-000000000002', u_ms,'负责人'),
    (v_company,'60000000-0000-0000-0000-000000000002', u_es,'成员');
  insert into milestones (id, company_id, project_id, name, due_date, status, done_at) values
    ('62000000-0000-0000-0000-000000000001', v_company,'60000000-0000-0000-0000-000000000001','需求冻结', current_date - 10,'done', current_date - 10),
    ('62000000-0000-0000-0000-000000000002', v_company,'60000000-0000-0000-0000-000000000001','联调完成', current_date + 30,'pending', null);
  insert into tasks (id, company_id, project_id, milestone_id, title, assignee_id, reporter_id, priority, status, due_date) values
    ('61000000-0000-0000-0000-000000000001', v_company,'60000000-0000-0000-0000-000000000001','62000000-0000-0000-0000-000000000002','订单接口改造', u_ed, u_md,'high','doing', current_date + 3),
    ('61000000-0000-0000-0000-000000000002', v_company,'60000000-0000-0000-0000-000000000001','62000000-0000-0000-0000-000000000001','架构评审会议', u_md, u_md,'medium','done', current_date - 5),
    ('61000000-0000-0000-0000-000000000003', v_company,'60000000-0000-0000-0000-000000000001',null,'核心模块单测补齐', u_ed, u_md,'high','todo', current_date - 1),
    ('61000000-0000-0000-0000-000000000004', v_company,'60000000-0000-0000-0000-000000000001',null,'客户UAT协调', u_es, u_md,'low','todo', current_date + 5),
    ('61000000-0000-0000-0000-000000000005', v_company,'60000000-0000-0000-0000-000000000002',null,'星辰尾款催收', u_ms, u_ms,'high','doing', current_date + 7),
    ('61000000-0000-0000-0000-000000000006', v_company,'60000000-0000-0000-0000-000000000002',null,'华信续约跟进', u_es, u_ms,'medium','todo', current_date + 10);
  insert into timesheets (company_id, user_id, project_id, task_id, work_date, hours, note) values
    (v_company, u_ed,'60000000-0000-0000-0000-000000000001','61000000-0000-0000-0000-000000000001', current_date - 1, 6, '接口联调'),
    (v_company, u_ed,'60000000-0000-0000-0000-000000000001',null, current_date - 2, 7, '改造方案'),
    (v_company, u_md,'60000000-0000-0000-0000-000000000001','61000000-0000-0000-0000-000000000002', current_date - 5, 4, '评审'),
    (v_company, u_es,'60000000-0000-0000-0000-000000000002','61000000-0000-0000-0000-000000000006', current_date - 1, 5, '客户电话会'),
    (v_company, u_ms,'60000000-0000-0000-0000-000000000002','61000000-0000-0000-0000-000000000005', current_date - 2, 3, '回款台账梳理');

  -- ===== 行政：资产 / 用品 / 会议室 =====
  insert into assets (id, company_id, code, name, category, status, current_user_id) values
    ('63000000-0000-0000-0000-000000000001', v_company,'ZC-001','MacBook Pro 14','电脑','in_use', u_ed),
    ('63000000-0000-0000-0000-000000000002', v_company,'ZC-002','ThinkPad X1','电脑','in_use', u_es),
    ('63000000-0000-0000-0000-000000000003', v_company,'ZC-003','爱普生投影仪','其他','idle', null),
    ('63000000-0000-0000-0000-000000000004', v_company,'ZC-004','4K显示器(双联)','其他','idle', null),
    ('63000000-0000-0000-0000-000000000005', v_company,'ZC-005','Pixel测试机','电脑','in_use', u_md),
    ('63000000-0000-0000-0000-000000000006', v_company,'ZC-006','惠普打印机','其他','repair', null);
  insert into asset_records (company_id, asset_id, action, user_id, note) values
    (v_company,'63000000-0000-0000-0000-000000000001','borrow', u_ed, '入职配发'),
    (v_company,'63000000-0000-0000-0000-000000000002','borrow', u_es, '入职配发');
  insert into supplies (id, company_id, name, unit, stock, alert_stock) values
    ('64000000-0000-0000-0000-000000000001', v_company,'A4复印纸','包',2,10),
    ('64000000-0000-0000-0000-000000000002', v_company,'签字笔','支',50,20),
    ('64000000-0000-0000-0000-000000000003', v_company,'便利贴','本',30,10),
    ('64000000-0000-0000-0000-000000000004', v_company,'Type-C数据线','根',8,5);
  insert into supply_records (company_id, supply_id, user_id, qty, action, note) values
    (v_company,'64000000-0000-0000-0000-000000000002', u_es, 1, 'out', null);
  insert into meeting_rooms (id, company_id, name, capacity, location, devices) values
    ('65000000-0000-0000-0000-000000000001', v_company,'泰山厅',10,'3F东侧','电视/白板'),
    ('65000000-0000-0000-0000-000000000002', v_company,'黄河厅',20,'3F西侧','投影/视频会议');
  insert into room_bookings (company_id, room_id, user_id, title, start_at, end_at) values
    (v_company,'65000000-0000-0000-0000-000000000001', u_ms,'客户方案评审', (current_date + 1) + time '14:00', (current_date + 1) + time '15:00');

  -- ===== 公告 / 知识库 =====
  insert into announcements (id, company_id, title, content, status, target_type, target_dept_ids, created_by, published_at) values
    ('66000000-0000-0000-0000-000000000001', v_company,'新年放假安排','2026年元旦假期为1月1日至1月3日，请各部门提前安排工作。','published','all', array[]::uuid[], u_hr, now() - interval '10 day'),
    ('66000000-0000-0000-0000-000000000002', v_company,'销售部季度启动会','本周五15:00 泰山厅召开Q1启动会，销售部全员参加。','published','dept', array[v_o2]::uuid[], u_hr, now() - interval '2 day'),
    ('66000000-0000-0000-0000-000000000003', v_company,'办公室装修通知（草稿）','下月办公区翻新，具体时间另行通知。','draft','all', array[]::uuid[], u_hr, null);
  insert into announcement_reads (company_id, announcement_id, user_id) values
    (v_company,'66000000-0000-0000-0000-000000000001', u_es);
  insert into kb_categories (id, company_id, name, sort) values
    ('67000000-0000-0000-0000-000000000001', v_company,'入职指南',1),
    ('67000000-0000-0000-0000-000000000002', v_company,'产品资料',2),
    ('67000000-0000-0000-0000-000000000003', v_company,'制度流程',3);
  insert into kb_articles (id, company_id, category_id, title, content, status, current_version, created_by) values
    ('68000000-0000-0000-0000-000000000001', v_company,'67000000-0000-0000-0000-000000000001','新员工入职指引','第一天：9:00到人事行政部报到…账号开通、设备领用、考勤组分配。','published',2, u_hr),
    ('68000000-0000-0000-0000-000000000002', v_company,'67000000-0000-0000-0000-000000000002','产品线总览','三款产品线：ERP/MES/数据平台。','published',1, u_hr),
    ('68000000-0000-0000-0000-000000000003', v_company,'67000000-0000-0000-0000-000000000003','报销制度（修订中）','报销流程调整草案。','draft',1, u_admin);
  insert into kb_versions (company_id, article_id, version, title, content, editor_id) values
    (v_company,'68000000-0000-0000-0000-000000000001',1,'新员工入职指引','第一天：9:00到人事行政部报到…', u_hr),
    (v_company,'68000000-0000-0000-0000-000000000001',2,'新员工入职指引','第一天：9:00到人事行政部报到…账号开通、设备领用、考勤组分配。', u_hr),
    (v_company,'68000000-0000-0000-0000-000000000002',1,'产品线总览','三款产品线：ERP/MES/数据平台。', u_hr),
    (v_company,'68000000-0000-0000-0000-000000000003',1,'报销制度（修订中）','报销流程调整草案。', u_admin);

  -- ===== 演示审批单（2 条） =====
  -- 1) emp_sales 请假（待 mgr_sales 审批，节点0）
  insert into approval_requests (company_id, type_code, title, applicant_id, form_data, current_node, submitted_at)
  values (v_company,'leave','请假申请：孙一诺 事假1天', u_es,
    jsonb_build_object('leave_type','事假','start_at',(current_date + 2)::text || ' 09:00','end_at',(current_date + 2)::text || ' 18:00','duration_days',1,'reason','家中事务'), 0, now() - interval '6 hour')
  returning id into v_req;
  insert into approval_nodes (company_id, request_id, idx, name, sign)
  values (v_company, v_req, 0, '直属主管审批', 'any');
  insert into approval_tasks (company_id, request_id, node_id, assignee_id)
  select v_company, v_req, id, u_ms from approval_nodes where request_id = v_req and idx = 0;
  insert into approval_actions (company_id, request_id, actor_id, action, detail)
  values (v_company, v_req, u_es, 'submit', jsonb_build_object('title','请假申请：孙一诺 事假1天'));
  insert into notifications (company_id, user_id, title, body, link)
  values (v_company, u_ms, '待你审批：请假申请：孙一诺 事假1天', '类型：请假申请', '/approvals/' || v_req::text);

  -- 2) emp_dev 报销（节点0已过 mgr_dev，节点1待 hr/admin）
  insert into approval_requests (company_id, type_code, title, applicant_id, form_data, current_node, submitted_at)
  values (v_company,'expense','费用报销：李书航 交通费350元', u_ed,
    jsonb_build_object('category','交通费','amount',350,'occurred_at',(current_date - 3)::text,'reason','客户现场支持往返高铁'), 1, now() - interval '1 day')
  returning id into v_req;
  insert into approval_nodes (company_id, request_id, idx, name, sign, status) values
    (v_company, v_req, 0, '直属主管审批', 'any', 'approved'),
    (v_company, v_req, 1, '公司管理员审批', 'any', 'pending');
  insert into approval_tasks (company_id, request_id, node_id, assignee_id, status, comment, acted_at) values
    (v_company, v_req,
      (select id from approval_nodes where request_id = v_req and idx = 0), u_md, 'approved', '属实', now() - interval '20 hour'),
    (v_company, v_req,
      (select id from approval_nodes where request_id = v_req and idx = 1), u_hr, 'pending', null, null),
    (v_company, v_req,
      (select id from approval_nodes where request_id = v_req and idx = 1), u_admin, 'pending', null, null);
  insert into approval_actions (company_id, request_id, actor_id, action, detail) values
    (v_company, v_req, u_ed, 'submit', jsonb_build_object('title','费用报销：李书航 交通费350元')),
    (v_company, v_req, u_md, 'agree', jsonb_build_object('node','直属主管审批','comment','属实'));

  -- ===== 系统参数 / 通知 / 审计 =====
  insert into system_params (key, company_id, value, remark) values
    ('site_name', v_company, '通用管理系统', '站点名称'),
    ('site_footer', v_company, '内部系统 · 仅限授权访问', '页脚'),
    ('demo_note', v_company, '演示数据，密码见 DEPLOY.md', '提示');
  insert into notifications (company_id, user_id, title, body, link) values
    (v_company, u_es, '新公告：销售部季度启动会', '本周五15:00 泰山厅', '/announcements/66000000-0000-0000-0000-000000000002'),
    (v_company, u_hr, '资产告警', 'A4复印纸库存低于预警值', '/admin/supplies');
  insert into audit_logs (company_id, user_id, action, object_type, object_id, after_data)
  values (v_company, u_admin, 'system.init', 'company', v_company::text,
    jsonb_build_object('seed','004'));

  raise notice 'seed done: company=% users=7 approvals=2', v_company;
end $$;
