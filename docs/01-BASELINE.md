# 需求基线与技术冻结（v1.0 · 2026-12-07）

## 0. 关键决策记录（不再逐项确认）
| # | 决策 | 理由 |
|---|------|------|
| D1 | Next.js 15(App Router)+TS+Tailwind v4+Supabase(Postgres/Auth/Storage/RLS)+Vercel | 零成本、云构建（手机端被禁止执行第三方下载代码，构建/CI 全在云端） |
| D2 | UI 用自研轻量组件库（Tailwind 实现），不引入重型组件库 | 手机端无法本地安装依赖，云端构建链越简越稳；仍保证统一/响应式/完整交互态 |
| D3 | 鉴权：Supabase Auth 邮箱+密码，注册关闭，账号由管理员创建；找回=邮件(免费额度受限)+管理员重置双通道 | 内部系统惯例，免付费邮件依赖 |
| D4 | 权限：权限点+角色+数据范围(all/dept/self) 存数据库，RLS 策略为最终裁决层；server action 二次校验 | 满足"后端/数据库独立校验" |
| D5 | 审批引擎：通用模板(节点/签核规则 any/all/动态审批人)，四类必做+补卡+资产报废两类复用引擎 | 引擎可扩展 |
| D6 | 审批通过的业务影响：请假→当日免异常；加班→时长入汇总与工资；报销→结果记录+通知；采购→采购单生成(到货入库联动办公用品)；补卡→考勤覆盖；资产报废→资产状态变更；Offer→转员工档案 | 业务闭环 |
| D7 | 个税：简化累计预扣法(5000/月起征、7 级累进)，公式公开可核对，界面标注"非正式报税口径" | 需求允许简化 |
| D8 | 多公司预留：所有表带 company_id（当前恒为种子公司） | 单公司运行，结构可扩展 |
| D9 | 文件：Supabase Storage 私有桶 attachments/resumes，附件表通用挂接，下载走服务端签名 URL | 免费额度 1GB |
| D10 | 手机无 git 二进制且禁止执行第三方下载代码 → 自写 Node 脚本走 GitHub Git Data API 提交推送；CI 用 GitHub Actions | 同为免费且合规 |

## 1. 角色
- super_admin 超级管理员：全局，含系统设置/字典/审计/角色管理
- company_admin 公司管理员：组织/员工/薪资/招聘/公告/看板（不含系统级角色权限点编辑）
- dept_manager 部门主管：本部门及下属审批、考勤查看、部门数据
- employee 普通员工：本人数据+授权只读

## 2. 权限点
org.read/org.write、role.read/role.write、emp.read/emp.write、appr.submit/appr.approve/appr.manage、att.self/att.dept.read/att.admin、pay.self/pay.admin、recruit.read/recruit.admin、crm.read/crm.write/crm.admin、proj.read/proj.write/proj.admin、timesheet.self、asset.read/asset.admin、room.book、supply.read/supply.admin、ann.read/ann.admin、kb.read/kb.admin、sys.read/sys.admin、audit.read、dash.admin

## 3. 页面清单（全部实现）
/login /forgot-password /auth/callback · / 工作台 · /org /org/employees /org/employees/[id] /org/roles · /approvals /approvals/new /approvals/[id] · /attendance /attendance/records /attendance/admin /attendance/summary · /payroll /payroll/admin · /recruit/jobs /recruit/candidates /recruit/candidates/[id] /recruit/offers · /crm /crm/customers/[id] /crm/opportunities /crm/contracts /crm/board · /projects /projects/[id] /timesheets · /assets /assets/bookings /assets/supplies · /announcements /announcements/[id] /kb /kb/[id] · /admin/system /admin/audit · /profile
统一要素：登录页、主布局(侧栏+顶栏+移动抽屉)、列表、表单、详情、确认弹窗、空态、加载态、错误态、权限不足提示。

## 4. 数据表（50 张，均含 company_id 预留多公司）
核心：companies, profiles, org_units, positions, employments
权限：roles, permissions, role_permissions, user_roles, login_attempts, audit_logs
审批：approval_types, approval_requests, approval_nodes, approval_tasks, approval_actions, approval_ccs, attachments
考勤：shift_types, attendance_groups, attendance_group_members, schedules, checkins, attendance_overrides
薪资：salary_items, employee_salaries, social_items, tax_brackets, payroll_periods, payslips
招聘：jobs, candidates, interviews, offers
销售：customers, contacts, follow_ups, opportunities, contracts, payment_plans
项目：projects, project_members, milestones, tasks, timesheets
行政：assets, asset_records, supplies, supply_records, purchase_orders, meeting_rooms, room_bookings
内容：announcements, announcement_reads, kb_categories, kb_articles, kb_versions
系统：dicts, dict_items, system_params, notifications

## 5. 审批状态机
request: pending→(approved|rejected|withdrawn)；node: pending→(approved|rejected|skipped)；task: pending→(approved|rejected|transferred|added)
顺序节点逐个推进；节点内 all=全员同意才过，any=一人同意即过；驳回即整单驳回；
同意/驳回/转办/加签/评论/抄送全记 timeline；重复审批与越权审批在 RPC 与前端双重拒绝。

## 6. 接口清单
- server actions：auth、org、approval、attendance、payroll、recruit、crm、project、asset、ann、kb、sys、generic crud（表白名单）
- route handlers：/auth/callback、/api/health、/api/files/[id]（附件签名下载）

## 7. 测试策略
- 单测(node:test，本机+CI)：审批状态机/any-all/越权、个税累计预扣边界、权限矩阵、会议室冲突检测
- CI：npm ci → tsc --noEmit → node --test；Vercel 云构建为编译+类型门禁；线上验收见 ACCEPTANCE.md

## 8. 环境变量
NEXT_PUBLIC_SUPABASE_URL、NEXT_PUBLIC_SUPABASE_ANON_KEY、SUPABASE_SERVICE_ROLE_KEY(仅服务端)、NEXT_PUBLIC_SITE_URL
