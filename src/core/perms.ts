// 角色权限矩阵（UI 菜单展示镜像；数据库 role_permissions 为唯一权威）
export const PERMS: { code: string; name: string; module: string }[] = [
  { code: 'org.read', name: '组织架构查看', module: '组织' },
  { code: 'org.write', name: '组织维护', module: '组织' },
  { code: 'emp.read', name: '员工信息查看', module: '员工' },
  { code: 'emp.write', name: '员工信息维护', module: '员工' },
  { code: 'appr.submit', name: '提交审批', module: '审批' },
  { code: 'appr.approve', name: '审批处理', module: '审批' },
  { code: 'att.self', name: '我的考勤', module: '考勤' },
  { code: 'att.dept.read', name: '部门考勤查看', module: '考勤' },
  { code: 'att.admin', name: '考勤管理', module: '考勤' },
  { code: 'pay.self', name: '我的薪资', module: '薪资' },
  { code: 'pay.admin', name: '薪资管理', module: '薪资' },
  { code: 'recruit.read', name: '招聘查看', module: '招聘' },
  { code: 'recruit.admin', name: '招聘管理', module: '招聘' },
  { code: 'crm.read', name: '客户查看', module: '客户' },
  { code: 'crm.write', name: '客户编辑', module: '客户' },
  { code: 'crm.admin', name: '客户管理', module: '客户' },
  { code: 'proj.read', name: '项目查看', module: '项目' },
  { code: 'proj.write', name: '项目编辑', module: '项目' },
  { code: 'proj.admin', name: '项目管理', module: '项目' },
  { code: 'asset.read', name: '资产查看', module: '行政' },
  { code: 'asset.admin', name: '资产管理', module: '行政' },
  { code: 'supply.read', name: '办公用品领用', module: '行政' },
  { code: 'supply.admin', name: '办公用品管理', module: '行政' },
  { code: 'ann.read', name: '公告阅读', module: '内容' },
  { code: 'ann.admin', name: '公告管理', module: '内容' },
  { code: 'kb.read', name: '知识库阅读', module: '内容' },
  { code: 'kb.write', name: '知识库撰写', module: '内容' },
  { code: 'kb.admin', name: '知识库管理', module: '内容' },
  { code: 'room.read', name: '会议室查看', module: '行政' },
  { code: 'room.book', name: '会议室预订', module: '行政' },
  { code: 'timesheet.self', name: '工时填报', module: '项目' },
  { code: 'dash.admin', name: '管理看板', module: '系统' },
  { code: 'sys.read', name: '系统设置查看', module: '系统' },
  { code: 'sys.admin', name: '系统管理', module: '系统' },
  { code: 'role.read', name: '角色查看', module: '系统' },
  { code: 'role.write', name: '角色维护', module: '系统' },
  { code: 'audit.read', name: '审计日志查看', module: '系统' },
];

export const ROLE_MENUS: Record<string, string[]> = {
  super_admin: PERMS.map((p) => p.code),
  company_admin: PERMS.filter((p) => p.code !== 'sys.admin').map((p) => p.code),
  dept_manager: [
    'org.read','emp.read','appr.submit','appr.approve','att.self','att.dept.read','pay.self',
    'recruit.read','crm.read','crm.write','proj.read','proj.write','asset.read','supply.read',
    'ann.read','kb.read','kb.write','room.read','room.book','timesheet.self',
  ],
  employee: [
    'appr.submit','att.self','pay.self','proj.read','asset.read','supply.read',
    'ann.read','kb.read','room.read','room.book','timesheet.self',
  ],
};

export function permsOfRole(role: string): string[] {
  return ROLE_MENUS[role] ?? [];
}
