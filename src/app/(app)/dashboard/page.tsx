import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { requireSession } from '@/lib/session';
import { Card, PageHeader, DTime, StatusBadge, Money } from '@/components/ui';

export default async function Dashboard() {
  const s = await requireSession();
  const sb = createClient();
  const { data: dash } = await sb.rpc('fn_my_dashboard');
  const d = (dash ?? {}) as Record<string, any>;

  const [{ data: myTasks }, { data: anns }] = await Promise.all([
    sb.from('tasks').select('id, title, status, priority, due_date, projects(name)').eq('assignee_id', s.userId).neq('status', 'done').order('due_date').limit(5),
    sb.from('announcements').select('id, title, published_at').eq('status', 'published').order('published_at', { ascending: false }).limit(4),
  ]);

  let admin: Record<string, any> | null = null;
  if (s.perms.includes('dash.admin')) {
    const { data } = await sb.rpc('fn_admin_dashboard');
    admin = data ?? null;
  }

  const today = d.today_checkin as Record<string, any> | null;

  return (
    <div>
      <PageHeader
        title={`你好，${s.profile?.full_name ?? s.email}`}
        desc={`${new Date().toLocaleDateString('zh-CN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}`}
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <Link href="/approvals?tab=todo"><Card className="hover:border-blue-400"><div className="text-xs text-slate-500">待我审批</div><div className="text-2xl font-bold mt-1">{d.todo_approvals ?? 0}</div></Card></Link>
        <Link href="/approvals?tab=sent"><Card className="hover:border-blue-400"><div className="text-xs text-slate-500">我发起的（审批中）</div><div className="text-2xl font-bold mt-1">{d.my_pending ?? 0}</div></Card></Link>
        <Link href="/tasks"><Card className="hover:border-blue-400"><div className="text-xs text-slate-500">未完成任务</div><div className="text-2xl font-bold mt-1">{d.open_tasks ?? 0}</div></Card></Link>
        <Link href="/notifications"><Card className="hover:border-blue-400"><div className="text-xs text-slate-500">未读通知</div><div className="text-2xl font-bold mt-1">{d.unread_notifs ?? 0}</div></Card></Link>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <div className="text-sm font-medium mb-2">今日考勤</div>
          {today ? (
            <div className="text-sm space-y-1">
              <div>上班：<DTime v={today.check_in} /> <StatusBadge status={today.in_status ?? 'normal'} /></div>
              <div>下班：<DTime v={today.check_out} /> {today.out_status ? <StatusBadge status={today.out_status} /> : <span className="text-slate-400">未打</span>}</div>
            </div>
          ) : (
            <div className="text-sm text-slate-400 mb-2">今日尚未打卡</div>
          )}
          {s.perms.includes('att.self') && (
            <Link href="/attendance" className="btn-primary mt-3 inline-flex">去打卡</Link>
          )}
          <div className="text-xs text-slate-400 mt-2">本月迟到 {d.month_late ?? 0} 次 · 加班 {d.month_overtime ?? 0} 小时</div>
        </Card>

        <Card>
          <div className="text-sm font-medium mb-2">我的任务</div>
          {(myTasks ?? []).length === 0 ? (
            <div className="text-sm text-slate-400">暂无未完成任务</div>
          ) : (
            <ul className="text-sm space-y-1.5">
              {(myTasks ?? []).map((t: any) => (
                <li key={t.id} className="flex items-center gap-2">
                  <StatusBadge status={t.priority} />
                  <Link href="/tasks" className="truncate hover:underline">{t.title}</Link>
                  <span className="text-xs text-slate-400 ml-auto whitespace-nowrap">{t.due_date ?? '无期限'}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <div className="text-sm font-medium mb-2">最新公告</div>
          {(anns ?? []).length === 0 ? (
            <div className="text-sm text-slate-400">暂无公告</div>
          ) : (
            <ul className="text-sm space-y-1.5">
              {(anns ?? []).map((a: any) => (
                <li key={a.id} className="flex gap-2">
                  <Link href={`/announcements/${a.id}`} className="text-blue-600 hover:underline truncate">{a.title}</Link>
                  <span className="text-xs text-slate-400 ml-auto whitespace-nowrap">{String(a.published_at ?? '').slice(0, 10)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {admin && (
          <Card>
            <div className="text-sm font-medium mb-2">管理看板</div>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div>在职 <b>{admin.headcount ?? '-'}</b> 人</div>
              <div>30天内入职 <b>{admin.new_hires_30d ?? '-'}</b> 人</div>
              <div>审批中 <b>{admin.pending_approvals ?? '-'}</b> 单</div>
              <div>平均审批 <b>{admin.avg_approval_hours ?? '-'}</b> 小时</div>
              <div>本月商机 <Money v={admin.pipeline_amount ?? 0} /></div>
              <div>本月薪资 <Money v={admin.month_payroll_net ?? 0} /></div>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
