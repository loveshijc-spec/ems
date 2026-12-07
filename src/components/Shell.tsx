import Link from 'next/link';
import { requireSession } from '@/lib/session';
import { createClient } from '@/lib/supabase/server';
import { logoutAction } from '@/app/actions/auth';

export default async function Shell({ children }: { children: React.ReactNode }) {
  const s = await requireSession();
  const sb = createClient();

  const [{ count: todoCount }, { count: unreadCount }] = await Promise.all([
    sb.from('approval_tasks').select('id', { count: 'exact', head: true }).eq('assignee_id', s.userId).eq('status', 'pending'),
    sb.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', s.userId).is('read_at', null),
  ]);

  const P = s.perms;
  const menu: { group: string; items: { href: string; label: string; show: boolean; badge?: number }[] }[] = [
    {
      group: '工作台',
      items: [
        { href: '/dashboard', label: '工作台', show: true, badge: todoCount ?? 0 },
        { href: '/notifications', label: '通知', show: true, badge: unreadCount ?? 0 },
        { href: '/directory', label: '通讯录', show: P.includes('emp.read') },
        { href: '/settings', label: '个人设置', show: true },
      ],
    },
    {
      group: '流程',
      items: [
        { href: '/approvals', label: '审批中心', show: P.includes('appr.submit') || P.includes('appr.approve') },
        { href: '/attendance', label: '考勤打卡', show: P.includes('att.self') },
        { href: '/attendance/admin', label: '考勤管理', show: P.includes('att.dept.read') || P.includes('att.admin') },
        { href: '/payroll', label: '我的薪资', show: P.includes('pay.self') },
        { href: '/payroll/admin', label: '薪资管理', show: P.includes('pay.admin') },
        { href: '/recruit', label: '招聘', show: P.includes('recruit.read') },
      ],
    },
    {
      group: '业务',
      items: [
        { href: '/crm', label: '客户与销售', show: P.includes('crm.read') },
        { href: '/projects', label: '项目', show: P.includes('proj.read') },
        { href: '/tasks', label: '我的任务', show: P.includes('proj.read') },
        { href: '/timesheets', label: '工时填报', show: P.includes('timesheet.self') },
      ],
    },
    {
      group: '行政',
      items: [
        { href: '/assets', label: '资产', show: P.includes('asset.read') },
        { href: '/supplies', label: '办公用品', show: P.includes('supply.read') },
        { href: '/rooms', label: '会议室', show: P.includes('room.read') },
      ],
    },
    {
      group: '内容',
      items: [
        { href: '/announcements', label: '公告', show: P.includes('ann.read') },
        { href: '/kb', label: '知识库', show: P.includes('kb.read') },
      ],
    },
    {
      group: '系统管理',
      items: [
        { href: '/admin/organization', label: '组织架构', show: P.includes('org.write') },
        { href: '/admin/employees', label: '员工管理', show: P.includes('emp.write') },
        { href: '/admin/roles', label: '角色权限', show: P.includes('role.read') },
        { href: '/admin/approval-types', label: '审批配置', show: P.includes('sys.admin') },
        { href: '/admin/system', label: '系统参数', show: P.includes('sys.read') },
        { href: '/admin/audit', label: '审计日志', show: P.includes('audit.read') },
      ],
    },
  ];

  return (
    <div className="flex min-h-screen">
      <aside className="hidden md:flex flex-col w-52 shrink-0 bg-slate-900 text-slate-300">
        <div className="px-4 py-4 text-white font-bold text-sm border-b border-slate-800">通用管理系统</div>
        <nav className="flex-1 overflow-y-auto py-2 text-sm">
          {menu.map((g) => {
            const items = g.items.filter((i) => i.show);
            if (!items.length) return null;
            return (
              <div key={g.group} className="mb-2">
                <div className="px-4 py-1 text-[11px] text-slate-500 uppercase">{g.group}</div>
                {items.map((i) => (
                  <Link key={i.href} href={i.href} className="flex items-center justify-between px-4 py-1.5 hover:bg-slate-800 hover:text-white">
                    <span>{i.label}</span>
                    {!!i.badge && (
                      <span className="bg-red-500 text-white text-[10px] rounded-full px-1.5">{i.badge > 99 ? '99+' : i.badge}</span>
                    )}
                  </Link>
                ))}
              </div>
            );
          })}
        </nav>
      </aside>
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between sticky top-0 z-10">
          <div className="md:hidden font-bold text-sm">通用管理系统</div>
          <div className="hidden md:block" />
          <div className="flex items-center gap-3 text-sm">
            <Link href="/notifications" className="relative text-slate-500 hover:text-slate-800">
              通知{!!unreadCount && <span className="absolute -top-2 -right-3 bg-red-500 text-white text-[10px] rounded-full px-1">{unreadCount > 99 ? '99+' : unreadCount}</span>}
            </Link>
            <span className="text-slate-700">
              {s.profile?.full_name ?? s.email}
              {s.profile?.dept_name ? <span className="text-slate-400 text-xs ml-1">{s.profile.dept_name}</span> : null}
            </span>
            <form action={logoutAction}>
              <button className="text-xs text-slate-400 hover:text-red-600">退出</button>
            </form>
          </div>
        </header>
        <div className="md:hidden overflow-x-auto bg-white border-b border-slate-200 flex gap-1 px-2 py-1.5 text-xs">
          {menu.flatMap((g) => g.items.filter((i) => i.show)).slice(0, 10).map((i) => (
            <Link key={i.href} href={i.href} className="px-2 py-1 rounded bg-slate-100 whitespace-nowrap">{i.label}</Link>
          ))}
        </div>
        <main className="flex-1 p-4 max-w-6xl w-full mx-auto">{children}</main>
        <footer className="text-center text-[11px] text-slate-400 py-3">内部系统 · 仅限授权访问</footer>
      </div>
    </div>
  );
}
