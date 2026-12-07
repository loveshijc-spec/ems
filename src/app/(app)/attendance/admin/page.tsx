import { createClient } from '@/lib/supabase/server';
import { requirePerm } from '@/lib/session';
import { Card, PageHeader, Table, Empty, ErrorBanner, Field, StatusBadge } from '@/components/ui';
import { overrideAction } from '@/app/actions/attendance';

export default async function AttendanceAdmin({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; month?: string }>;
}) {
  const sp = await searchParams;
  const s = await requirePerm('att.dept.read');
  const sb = createClient();
  const month = sp.month ?? new Date().toISOString().slice(0, 7);
  const from = `${month}-01`;
  const last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0));
  const to = last.toISOString().slice(0, 10);

  const [{ data: rows }, { data: members }, { data: overrides }] = await Promise.all([
    sb.rpc('fn_att_summary', { p_from: from, p_to: to }),
    sb.from('profiles').select('id, full_name, org_units(name)').eq('is_active', true).order('full_name'),
    sb.from('attendance_overrides').select('*, profiles(full_name)').gte('work_date', from).lte('work_date', to).order('work_date', { ascending: false }).limit(30),
  ]);

  const canAdmin = s.perms.includes('att.admin');

  return (
    <div>
      <PageHeader
        title="考勤管理"
        desc={`可见范围由数据权限决定（本月 ${month}）`}
        actions={
          <form className="flex gap-2 items-center">
            <input type="month" name="month" defaultValue={month} className="input !w-auto" />
            <button className="btn-ghost">切换月份</button>
          </form>
        }
      />
      <ErrorBanner msg={sp.error} />

      <div className="mb-4">
        {(rows ?? []).length === 0 ? (
          <Empty text="可见范围内暂无考勤数据" />
        ) : (
          <Table head={['员工', '部门', '应出勤', '实出勤', '迟到', '早退', '缺卡', '请假(天)', '加班(h)', '补卡']}>
            {(rows as any[]).map((r) => (
              <tr key={r.user_id}>
                <td className="td">{r.full_name}</td>
                <td className="td">{r.dept_name ?? '-'}</td>
                <td className="td">{r.required_days}</td>
                <td className="td">{r.present_days}</td>
                <td className="td">{r.late_count ? <span className="text-amber-600">{r.late_count}</span> : 0}</td>
                <td className="td">{r.early_count ? <span className="text-amber-600">{r.early_count}</span> : 0}</td>
                <td className="td">{r.missing_count ? <span className="text-red-600">{r.missing_count}</span> : 0}</td>
                <td className="td">{r.leave_days}</td>
                <td className="td">{r.overtime_hours}</td>
                <td className="td">{r.adjustment_count}</td>
              </tr>
            ))}
          </Table>
        )}
      </div>

      {canAdmin && (
        <Card className="mb-4">
          <div className="text-sm font-medium mb-2">补卡 / 假期 / 加班登记（自动计入汇总）</div>
          <form action={overrideAction} className="grid md:grid-cols-5 gap-2 items-end">
            <Field label="员工">
              <select name="user_id" required className="input">
                <option value="" disabled>选择</option>
                {(members ?? []).map((m: any) => (
                  <option key={m.id} value={m.id}>{m.full_name}{m.org_units?.name ? `（${m.org_units.name}）` : ''}</option>
                ))}
              </select>
            </Field>
            <Field label="日期">
              <input type="date" name="work_date" required className="input" />
            </Field>
            <Field label="类型">
              <select name="field" className="input">
                <option value="check_in">补上班卡</option>
                <option value="check_out">补下班卡</option>
                <option value="leave">请假（天）</option>
                <option value="overtime">加班（小时）</option>
              </select>
            </Field>
            <Field label="数值（如 09:05 / 1 / 2.5）">
              <input name="value" required className="input" />
            </Field>
            <Field label="原因">
              <div className="flex gap-2">
                <input name="reason" className="input" />
                <button className="btn-primary whitespace-nowrap">登记</button>
              </div>
            </Field>
          </form>
        </Card>
      )}

      <div>
        <div className="text-sm font-medium mb-2">最近登记</div>
        {(overrides ?? []).length === 0 ? (
          <Empty text="暂无补登记录" />
        ) : (
          <Table head={['员工', '日期', '类型', '数值', '来源', '原因']}>
            {(overrides ?? []).map((o: any) => (
              <tr key={o.id}>
                <td className="td">{o.profiles?.full_name ?? '-'}</td>
                <td className="td">{o.work_date}</td>
                <td className="td"><StatusBadge status={o.field === 'leave' ? 'missing' : o.field === 'overtime' ? 'normal' : 'pending'} /> {o.field}</td>
                <td className="td">{o.value}</td>
                <td className="td text-xs">{o.source}</td>
                <td className="td text-xs text-slate-500">{o.reason ?? ''}</td>
              </tr>
            ))}
          </Table>
        )}
      </div>
    </div>
  );
}
