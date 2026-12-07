import { createClient } from '@/lib/supabase/server';
import { requirePerm } from '@/lib/session';
import { Card, PageHeader, DTime, StatusBadge, Table, Empty, ErrorBanner, Field } from '@/components/ui';
import { checkinAction } from '@/app/actions/attendance';

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string; month?: string }>;
}) {
  const sp = await searchParams;
  await requirePerm('att.self');
  const sb = createClient();
  const month = sp.month ?? new Date().toISOString().slice(0, 7);

  const s = await requirePerm('att.self');
  const from = `${month}-01`;
  const to = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10);

  const { data: me } = await sb.from('profiles').select('id').eq('id', s.userId).maybeSingle();
  void me;

  const [{ data: records }, { data: today }] = await Promise.all([
    sb.from('checkins').select('*').eq('user_id', s.userId).gte('work_date', from).lte('work_date', to).order('work_date', { ascending: false }),
    sb.from('checkins').select('*').eq('user_id', s.userId).eq('work_date', new Date().toISOString().slice(0, 10)).maybeSingle(),
  ]);

  const counts = { late: 0, early: 0, missing: 0 };
  (records ?? []).forEach((r: any) => {
    if (r.in_status === 'late') counts.late++;
    if (r.out_status === 'early') counts.early++;
    if (r.in_status === 'missing' || r.out_status === 'missing') counts.missing++;
  });

  return (
    <div>
      <PageHeader
        title="考勤打卡"
        desc="标准班 09:00-18:00（宽限10分钟）· 时区 Asia/Shanghai"
        actions={
          <form className="flex gap-2 items-center">
            <input type="month" name="month" defaultValue={month} className="input !w-auto" />
            <button className="btn-ghost">切换月份</button>
          </form>
        }
      />
      <ErrorBanner msg={sp.error} />

      <Card className="mb-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="text-sm">
            <div>今日上班：<DTime v={today?.check_in ?? null} /> {today?.in_status ? <StatusBadge status={today.in_status} /> : <span className="text-slate-400">未打</span>}</div>
            <div className="mt-1">今日下班：<DTime v={today?.check_out ?? null} /> {today?.out_status ? <StatusBadge status={today.out_status} /> : <span className="text-slate-400">未打</span>}</div>
          </div>
          <div className="flex gap-2">
            <form action={checkinAction}>
              <input type="hidden" name="kind" value="in" />
              <button className="btn-primary">打上班卡</button>
            </form>
            <form action={checkinAction}>
              <input type="hidden" name="kind" value="out" />
              <button className="btn-ghost">打下班卡</button>
            </form>
          </div>
        </div>
        <div className="text-xs text-slate-400 mt-2">
          本月统计：迟到 {counts.late} 次 · 早退 {counts.early} 次 · 缺卡 {counts.missing} 次
        </div>
      </Card>

      {(records ?? []).length === 0 ? (
        <Empty text="本月暂无打卡记录" />
      ) : (
        <Table head={['日期', '上班', '状态', '下班', '状态', '备注']}>
          {(records ?? []).map((r: any) => (
            <tr key={r.id}>
              <td className="td">{r.work_date}</td>
              <td className="td">{r.check_in ? <DTime v={r.check_in} /> : <span className="text-slate-400">-</span>}</td>
              <td className="td"><StatusBadge status={r.in_status} /></td>
              <td className="td">{r.check_out ? <DTime v={r.check_out} /> : <span className="text-slate-400">-</span>}</td>
              <td className="td"><StatusBadge status={r.out_status} /></td>
              <td className="td text-xs text-slate-400">{r.remark ?? ''}</td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
