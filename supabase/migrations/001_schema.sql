-- 001_schema.sql — 表结构 + 权限辅助 + RLS 策略（公司通用管理系统）
-- 幂等：可重复执行（drop ... if exists / create ... if not exists / drop policy if exists）

create extension if not exists pgcrypto;

-- ================= 1. 核心组织 =================
create table if not exists companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text,
  created_at timestamptz not null default now()
);

create table if not exists org_units (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  parent_id uuid references org_units(id),
  name text not null,
  code text,
  leader_id uuid,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists positions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  name text not null,
  level int not null default 0,
  remark text,
  created_at timestamptz not null default now()
);

create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  company_id uuid not null references companies(id),
  emp_no text,
  full_name text not null,
  email text,
  phone text,
  dept_id uuid references org_units(id),
  position_id uuid references positions(id),
  manager_id uuid references profiles(id),
  is_active boolean not null default true,
  hired_at date,
  extra jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists employments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  user_id uuid not null references profiles(id) on delete cascade,
  dept_id uuid references org_units(id),
  position_id uuid references positions(id),
  is_primary boolean not null default true,
  start_date date not null default current_date,
  end_date date,
  created_at timestamptz not null default now()
);

-- ================= 2. 权限 =================
create table if not exists roles (
  code text primary key,
  company_id uuid references companies(id),
  name text not null,
  is_system boolean not null default false,
  remark text,
  created_at timestamptz not null default now()
);

create table if not exists permissions (
  code text primary key,
  name text not null,
  module text not null,
  sort int not null default 0
);

create table if not exists role_permissions (
  role_code text not null references roles(code) on delete cascade,
  perm_code text not null references permissions(code) on delete cascade,
  primary key (role_code, perm_code)
);

create table if not exists user_roles (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  user_id uuid not null references profiles(id) on delete cascade,
  role_code text not null references roles(code),
  scope text not null default 'self' check (scope in ('all','dept','self')),
  dept_id uuid references org_units(id),
  created_at timestamptz not null default now(),
  unique (user_id, role_code)
);

create table if not exists login_attempts (
  id bigint generated always as identity primary key,
  email text not null,
  ip text,
  ok boolean not null,
  created_at timestamptz not null default now()
);

create table if not exists audit_logs (
  id bigint generated always as identity primary key,
  company_id uuid references companies(id),
  user_id uuid references profiles(id),
  action text not null,
  object_type text not null,
  object_id text,
  before_data jsonb,
  after_data jsonb,
  ip text,
  ua text,
  created_at timestamptz not null default now()
);

-- ================= 3. 审批 =================
create table if not exists approval_types (
  code text primary key,
  company_id uuid not null references companies(id),
  name text not null,
  icon text,
  form_schema jsonb not null default '[]'::jsonb,
  node_template jsonb not null default '[]'::jsonb,
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists approval_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  type_code text not null references approval_types(code),
  title text not null,
  applicant_id uuid not null references profiles(id),
  form_data jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending','approved','rejected','withdrawn','cancelled')),
  current_node int not null default 0,
  related_id uuid,
  result_note text,
  submitted_at timestamptz not null default now(),
  finished_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists approval_nodes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  request_id uuid not null references approval_requests(id) on delete cascade,
  idx int not null,
  name text not null,
  sign text not null default 'any' check (sign in ('any','all')),
  status text not null default 'pending' check (status in ('pending','approved','rejected','skipped')),
  created_at timestamptz not null default now()
);

create table if not exists approval_tasks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  request_id uuid not null references approval_requests(id) on delete cascade,
  node_id uuid not null references approval_nodes(id) on delete cascade,
  assignee_id uuid not null references profiles(id),
  status text not null default 'pending' check (status in ('pending','approved','rejected','transferred','added')),
  comment text,
  acted_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists approval_actions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  request_id uuid not null references approval_requests(id) on delete cascade,
  actor_id uuid references profiles(id),
  action text not null check (action in ('submit','withdraw','agree','reject','transfer','addsign','cc','comment','finish')),
  detail jsonb not null default '{}'::jsonb,
  ip text,
  created_at timestamptz not null default now()
);

create table if not exists approval_ccs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  request_id uuid not null references approval_requests(id) on delete cascade,
  user_id uuid not null references profiles(id),
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (request_id, user_id)
);

create table if not exists attachments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  bucket text not null check (bucket in ('attachments','resumes')),
  path text not null,
  name text not null,
  size bigint not null default 0,
  content_type text,
  owner_type text not null default 'other',
  owner_id uuid,
  uploaded_by uuid not null references profiles(id),
  created_at timestamptz not null default now()
);

-- ================= 4. 考勤 =================
create table if not exists shift_types (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  name text not null,
  start_time time not null default '09:00',
  end_time time not null default '18:00',
  grace_minutes int not null default 10,
  created_at timestamptz not null default now()
);

create table if not exists attendance_groups (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  name text not null,
  shift_id uuid references shift_types(id),
  workdays int[] not null default '{1,2,3,4,5}',
  leader_id uuid references profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists attendance_group_members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  group_id uuid not null references attendance_groups(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  unique (group_id, user_id)
);

create table if not exists schedules (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  user_id uuid not null references profiles(id) on delete cascade,
  work_date date not null,
  shift_id uuid references shift_types(id),   -- null = 休息
  created_at timestamptz not null default now(),
  unique (user_id, work_date)
);

create table if not exists checkins (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  user_id uuid not null references profiles(id) on delete cascade,
  work_date date not null,
  check_in timestamptz,
  check_out timestamptz,
  in_status text check (in_status in ('normal','late','missing')),
  out_status text check (out_status in ('normal','early','missing')),
  note text,
  created_at timestamptz not null default now(),
  unique (user_id, work_date)
);

create table if not exists attendance_overrides (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  user_id uuid not null references profiles(id),
  work_date date not null,
  field text not null check (field in ('check_in','check_out','leave','overtime')),
  value text,
  reason text,
  source text not null default 'admin' check (source in ('admin','approval')),
  approval_request_id uuid references approval_requests(id),
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

-- ================= 5. 薪资 =================
create table if not exists salary_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  code text not null,
  name text not null,
  kind text not null check (kind in ('earning','deduction')),
  default_amount numeric(12,2) not null default 0,
  sort int not null default 0,
  unique (company_id, code)
);

create table if not exists employee_salaries (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  user_id uuid not null references profiles(id) on delete cascade,
  item_code text not null,
  amount numeric(12,2) not null default 0,
  effective_from date not null default current_date,
  created_at timestamptz not null default now(),
  unique (user_id, item_code, effective_from)
);

create table if not exists social_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  code text not null,
  name text not null,
  personal_rate numeric(6,4) not null default 0,
  company_rate numeric(6,4) not null default 0,
  base_floor numeric(12,2) not null default 0,
  base_cap numeric(12,2) not null default 0,
  active boolean not null default true,
  unique (company_id, code)
);

create table if not exists tax_brackets (
  id int primary key,
  floor numeric(12,2) not null,
  ceiling numeric(12,2),
  rate numeric(6,4) not null,
  quick_deduction numeric(12,2) not null default 0
);

create table if not exists payroll_periods (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  year_month text not null check (year_month ~ '^\d{4}-\d{2}$'),
  status text not null default 'draft' check (status in ('draft','sealed')),
  generated_at timestamptz,
  sealed_at timestamptz,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  unique (company_id, year_month)
);

create table if not exists payslips (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  period_id uuid not null references payroll_periods(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  base numeric(12,2) not null default 0,
  allowances numeric(12,2) not null default 0,
  overtime_pay numeric(12,2) not null default 0,
  gross numeric(12,2) not null default 0,
  social_personal numeric(12,2) not null default 0,
  tax numeric(12,2) not null default 0,
  net numeric(12,2) not null default 0,
  lines jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (period_id, user_id)
);

-- ================= 6. 招聘 =================
create table if not exists jobs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  title text not null,
  dept_id uuid references org_units(id),
  headcount int not null default 1,
  status text not null default 'open' check (status in ('open','closed')),
  requirements text,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists candidates (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  job_id uuid references jobs(id),
  name text not null,
  phone text,
  email text,
  source text,
  stage text not null default 'new' check (stage in ('new','screening','interview','offer','hired','rejected')),
  resume_attachment_id uuid references attachments(id),
  note text,
  owner_id uuid references profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists interviews (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  candidate_id uuid not null references candidates(id) on delete cascade,
  scheduled_at timestamptz not null,
  interviewer_ids uuid[] not null default '{}',
  mode text not null default 'onsite',
  result text not null default 'pending' check (result in ('pending','pass','fail')),
  score int,
  feedback text,
  created_at timestamptz not null default now()
);

create table if not exists offers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  candidate_id uuid not null references candidates(id) on delete cascade,
  position_name text not null,
  dept_id uuid references org_units(id),
  salary_monthly numeric(12,2) not null default 0,
  start_date date,
  status text not null default 'draft' check (status in ('draft','pending','approved','rejected','converted')),
  approval_request_id uuid references approval_requests(id),
  created_at timestamptz not null default now()
);

-- ================= 7. 客户与销售 =================
create table if not exists customers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  name text not null,
  industry text,
  source text,
  status text not null default 'active' check (status in ('active','inactive')),
  owner_id uuid not null references profiles(id),
  remark text,
  created_at timestamptz not null default now()
);

create table if not exists contacts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  customer_id uuid not null references customers(id) on delete cascade,
  name text not null,
  title text,
  phone text,
  email text,
  wechat text,
  created_at timestamptz not null default now()
);

create table if not exists follow_ups (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  customer_id uuid not null references customers(id) on delete cascade,
  user_id uuid not null references profiles(id),
  content text not null,
  method text not null default 'call' check (method in ('call','visit','wechat','email','other')),
  next_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists opportunities (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  customer_id uuid not null references customers(id) on delete cascade,
  title text not null,
  amount numeric(14,2) not null default 0,
  stage text not null default 'prospecting' check (stage in ('prospecting','qualified','proposal','negotiation','won','lost')),
  expected_date date,
  owner_id uuid references profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists contracts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  customer_id uuid not null references customers(id) on delete cascade,
  opportunity_id uuid references opportunities(id),
  title text not null,
  amount numeric(14,2) not null default 0,
  sign_date date,
  status text not null default 'active' check (status in ('active','done','terminated')),
  owner_id uuid references profiles(id),
  attachment_id uuid references attachments(id),
  created_at timestamptz not null default now()
);

create table if not exists payment_plans (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  contract_id uuid not null references contracts(id) on delete cascade,
  customer_id uuid not null references customers(id) on delete cascade,
  due_date date not null,
  amount numeric(14,2) not null default 0,
  status text not null default 'pending' check (status in ('pending','paid','overdue')),
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

-- ================= 8. 项目与任务 =================
create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  name text not null,
  code text,
  owner_id uuid not null references profiles(id),
  status text not null default 'planning' check (status in ('planning','active','paused','done','cancelled')),
  start_date date,
  end_date date,
  remark text,
  created_at timestamptz not null default now()
);

create table if not exists project_members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  project_id uuid not null references projects(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  role_in_project text,
  unique (project_id, user_id)
);

create table if not exists milestones (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  project_id uuid not null references projects(id) on delete cascade,
  name text not null,
  due_date date,
  status text not null default 'pending' check (status in ('pending','done')),
  done_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists tasks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  project_id uuid not null references projects(id) on delete cascade,
  milestone_id uuid references milestones(id),
  title text not null,
  assignee_id uuid references profiles(id),
  reporter_id uuid references profiles(id),
  priority text not null default 'medium' check (priority in ('low','medium','high','urgent')),
  status text not null default 'todo' check (status in ('todo','doing','blocked','done')),
  due_date date,
  done_at timestamptz,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists timesheets (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  user_id uuid not null references profiles(id) on delete cascade,
  project_id uuid not null references projects(id),
  task_id uuid references tasks(id),
  work_date date not null,
  hours numeric(4,1) not null check (hours > 0 and hours <= 24),
  note text,
  created_at timestamptz not null default now()
);
-- 同一人同日同任务只报一次（PG15 NULLS NOT DISTINCT）
create unique index if not exists uq_timesheet on timesheets (user_id, work_date, project_id, task_id) nulls not distinct;

-- ================= 9. 行政资产 =================
create table if not exists assets (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  code text not null,
  name text not null,
  category text,
  status text not null default 'idle' check (status in ('idle','in_use','repair','scrapped')),
  location text,
  value numeric(12,2) not null default 0,
  buy_date date,
  current_user_id uuid references profiles(id),
  remark text,
  created_at timestamptz not null default now(),
  unique (company_id, code)
);

create table if not exists asset_records (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  asset_id uuid not null references assets(id) on delete cascade,
  action text not null check (action in ('borrow','return','scrap')),
  user_id uuid references profiles(id),
  approval_request_id uuid references approval_requests(id),
  note text,
  created_at timestamptz not null default now()
);

create table if not exists supplies (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  name text not null,
  unit text not null default '件',
  stock int not null default 0,
  alert_stock int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists supply_records (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  supply_id uuid not null references supplies(id) on delete cascade,
  user_id uuid not null references profiles(id),
  qty int not null,
  action text not null check (action in ('out','in')),
  note text,
  created_at timestamptz not null default now()
);

create table if not exists purchase_orders (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  request_id uuid not null references approval_requests(id),
  title text not null,
  spec text,
  qty int not null default 1,
  budget numeric(14,2) not null default 0,
  supply_id uuid references supplies(id),  -- 到货后入库到哪个办公用品
  status text not null default 'approved' check (status in ('approved','arrived','cancelled')),
  arrived_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists meeting_rooms (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  name text not null,
  location text,
  capacity int not null default 4,
  devices text,
  created_at timestamptz not null default now()
);

create table if not exists room_bookings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  room_id uuid not null references meeting_rooms(id) on delete cascade,
  user_id uuid not null references profiles(id),
  title text not null,
  start_at timestamptz not null,
  end_at timestamptz not null,
  status text not null default 'booked' check (status in ('booked','cancelled')),
  created_at timestamptz not null default now(),
  check (end_at > start_at)
);

-- ================= 10. 公告与知识库 =================
create table if not exists announcements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  title text not null,
  content text not null,
  status text not null default 'draft' check (status in ('draft','published','withdrawn')),
  target_type text not null default 'all' check (target_type in ('all','dept')),
  target_dept_ids uuid[] not null default '{}',
  created_by uuid not null references profiles(id),
  published_at timestamptz,
  withdrawn_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists announcement_reads (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  announcement_id uuid not null references announcements(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  read_at timestamptz not null default now(),
  unique (announcement_id, user_id)
);

create table if not exists kb_categories (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  name text not null,
  parent_id uuid references kb_categories(id),
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists kb_articles (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  category_id uuid references kb_categories(id),
  title text not null,
  content text not null default '',
  status text not null default 'draft' check (status in ('draft','published')),
  current_version int not null default 1,
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists kb_versions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  article_id uuid not null references kb_articles(id) on delete cascade,
  version int not null,
  title text not null,
  content text not null,
  editor_id uuid references profiles(id),
  created_at timestamptz not null default now(),
  unique (article_id, version)
);

-- ================= 11. 系统 =================
create table if not exists dicts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  code text not null,
  name text not null,
  unique (company_id, code)
);

create table if not exists dict_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  dict_code text not null,
  value text not null,
  label text not null,
  sort int not null default 0,
  active boolean not null default true
);

create table if not exists system_params (
  key text primary key,
  company_id uuid not null references companies(id),
  value text not null default '',
  remark text,
  updated_by uuid references profiles(id),
  updated_at timestamptz not null default now()
);

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id),
  user_id uuid not null references profiles(id) on delete cascade,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

-- ================= 12. 索引 =================
create index if not exists idx_profiles_dept on profiles(dept_id);
create index if not exists idx_org_parent on org_units(parent_id);
create index if not exists idx_appr_req_status on approval_requests(status);
create index if not exists idx_appr_req_applicant on approval_requests(applicant_id);
create index if not exists idx_appr_task_assignee on approval_tasks(assignee_id, status);
create index if not exists idx_appr_node_req on approval_nodes(request_id);
create index if not exists idx_checkins_date on checkins(work_date);
create index if not exists idx_tasks_proj on tasks(project_id);
create index if not exists idx_tasks_assignee on tasks(assignee_id, status);
create index if not exists idx_notif_user on notifications(user_id, read_at);
create index if not exists idx_audit_created on audit_logs(created_at desc);
create index if not exists idx_cust_owner on customers(owner_id);
create index if not exists idx_times_user on timesheets(user_id, work_date);

-- updated_at 触发器
create or replace function fn_touch_updated() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

do $$ declare t text;
begin
  for t in select unnest(array['profiles','org_units','announcements','kb_articles','system_params'])
  loop
    execute format('drop trigger if exists trg_touch_%1$s on %1$s; create trigger trg_touch_%1$s before update on %1$s for each row execute function fn_touch_updated();', t);
  end loop;
end $$;

-- ================= 13. 权限辅助函数（SECURITY DEFINER：RLS 判定统一入口） =================
create or replace function fn_company_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from companies order by created_at limit 1
$$;

create or replace function fn_has_perm(p_user uuid, p_perm text) returns boolean
language sql stable security definer set search_path = public as $$
  select
    exists (select 1 from user_roles ur where ur.user_id = p_user and ur.role_code = 'super_admin')
    or exists (
      select 1 from user_roles ur
      join role_permissions rp on rp.role_code = ur.role_code
      where ur.user_id = p_user and rp.perm_code = p_perm
    )
$$;

create or replace function fn_perm_scope(p_user uuid, p_perm text) returns text
language plpgsql stable security definer set search_path = public as $$
declare s text;
begin
  if exists (select 1 from user_roles ur where ur.user_id = p_user and ur.role_code = 'super_admin') then
    return 'all';
  end if;
  select max(case ur.scope when 'all' then 3 when 'dept' then 2 when 'self' then 1 end)::text
    into s
  from user_roles ur join role_permissions rp on rp.role_code = ur.role_code
  where ur.user_id = p_user and rp.perm_code = p_perm;
  return case s when '3' then 'all' when '2' then 'dept' when '1' then 'self' else null end;
end $$;

create or replace function fn_dept_subtree(p_dept uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  with recursive t as (
    select id from org_units where id = p_dept
    union all
    select o.id from org_units o join t on o.parent_id = t.id
  ) select id from t
$$;

create or replace function fn_scope_dept_ids(p_user uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select fn_dept_subtree(ur.dept_id) from user_roles ur
  where ur.user_id = p_user and ur.scope = 'dept' and ur.dept_id is not null
  union
  select fn_dept_subtree(p.dept_id) from profiles p where p.id = p_user and p.dept_id is not null
$$;

-- 某权限下可见的用户集合（数据范围 all/dept/self；始终包含本人）
create or replace function fn_visible_user_ids(p_user uuid, p_perm text) returns setof uuid
language plpgsql stable security definer set search_path = public as $$
declare s text; ids uuid[];
begin
  s := fn_perm_scope(p_user, p_perm);
  if s is null then return next p_user; return; end if;
  if s = 'all' then
    select array_agg(id) into ids from profiles where company_id = fn_company_id();
  elsif s = 'dept' then
    select array_agg(id) into ids from profiles
    where dept_id in (select fn_scope_dept_ids(p_user));
  else
    ids := array[p_user];
  end if;
  if ids is null then ids := array[p_user]; end if;
  if not (p_user = any(ids)) then ids := array_append(ids, p_user); end if;
  return query select unnest(ids);
end $$;

create or replace function fn_is_admin(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from user_roles ur
    where ur.user_id = p_user and ur.role_code in ('super_admin','company_admin')
  )
$$;

-- 审计写入（唯一入口；防伪造）
create or replace function fn_audit_write(p_action text, p_object_type text, p_object_id text,
  p_before jsonb default null, p_after jsonb default null, p_ip text default null, p_ua text default null)
returns void
language sql security definer set search_path = public as $$
  insert into audit_logs (company_id, user_id, action, object_type, object_id, before_data, after_data, ip, ua)
  values (fn_company_id(), auth.uid(), p_action, p_object_type, p_object_id, p_before, p_after, p_ip, p_ua)
$$;

-- 通知
create or replace function fn_notify(p_user uuid, p_title text, p_body text default null, p_link text default null)
returns void
language sql security definer set search_path = public as $$
  insert into notifications (company_id, user_id, title, body, link)
  values (fn_company_id(), p_user, p_title, p_body, p_link)
$$;

create or replace function fn_notify_many(p_users uuid[], p_title text, p_body text default null, p_link text default null)
returns void
language sql security definer set search_path = public as $$
  select fn_notify(u, p_title, p_body, p_link) from unnest(p_users) u
$$;

-- 登录失败限制
create or replace function fn_record_login(p_email text, p_ip text, p_ok boolean) returns void
language sql security definer set search_path = public as $$
  insert into login_attempts (email, ip, ok) values (lower(p_email), p_ip, p_ok)
$$;

create or replace function fn_login_blocked_minutes(p_email text) returns int
language plpgsql stable security definer set search_path = public as $$
declare c int; t timestamptz;
begin
  select count(*), min(created_at) into c, t
  from login_attempts
  where email = lower(p_email) and ok = false and created_at > now() - interval '15 minutes';
  if c >= 5 then
    return greatest(1, ceil(15 - extract(epoch from (now() - t)) / 60.0)::int);
  end if;
  return 0;
end $$;

-- ===== v5 兼容列（004 seed 所需，幂等重复执行安全）=====
alter table companies add column if not exists short_name text;
alter table companies add column if not exists status text default 'active';
alter table org_units add column if not exists sort integer;
alter table positions add column if not exists level integer;
alter table permissions add column if not exists sort integer;
alter table dict_items add column if not exists sort integer;
alter table salary_items add column if not exists taxable boolean default true;
alter table salary_items add column if not exists active boolean default true;
alter table tax_brackets add column if not exists level integer;
alter table tax_brackets add column if not exists note text;
alter table shift_types add column if not exists start_time time;
alter table shift_types add column if not exists end_time time;
alter table shift_types add column if not exists grace_minutes integer;
alter table attendance_groups add column if not exists workdays integer[];
alter table approval_types add column if not exists sort integer;
alter table jobs add column if not exists headcount integer;
alter table supplies add column if not exists stock integer;
alter table supplies add column if not exists alert_stock integer;
alter table supply_records add column if not exists qty integer;
alter table meeting_rooms add column if not exists capacity integer;
alter table kb_categories add column if not exists sort integer;
alter table kb_articles add column if not exists current_version integer;
alter table kb_versions add column if not exists version integer;
alter table approval_requests add column if not exists current_node integer;
alter table approval_nodes add column if not exists idx integer;
