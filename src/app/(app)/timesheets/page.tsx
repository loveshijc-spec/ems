import { createClient } from '@/lib/supabase/server';
import { requirePerm } from '@/lib/session';
import { PageHeader, Card, Table, Empty, ErrorBanner, Field } from '@/components/ui';
import { timesheetSaveAction } from '@/app/actions/projects';

export default async function Timesheets({ searchParams }: { searchParams: Promise<{ error?: string; week?: string }> }) {
  const sp = await searchParams;
  const s = await requirePerm('timesheet.self');
  const sb = createClient();

  const now = new Date();
  const dow = now.getDay() || 7;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dow + 1);
  const from = monday.toISOString().slice(0, 10);
  const to = new Date(monday.getTime() + 6 * 86400000).toISOString().slice(0, 10);

  const [{ data: rows }, { data: projects }, { data: tasks }] = await Promise.all([
    sb.from('timesheets').select('*, projects(name), tasks(title)').eq('user_id', s.userId).gte('work_date', from).lte('work_date', to).order('work_date'),
    sb.from('projects').select('id, name'),
    sb.from('tasks').select('id, title').neq('status', 'done'),
  ]);

  const total = (rows ?? []).reduce((a, b: any) => a + Number(b.hours ?? 0), 0);
  const days: string[] = [];
  for (let i = 0; i < 7; i++) days.push(new Date(monday.getTime() + i * 86400000).toISOString().slice(0, 10));

  return (
    <div>
      <PageHeader title="工时填报" desc={`本周 ${from} ~ ${to} · 合计 ${total} 小时`} />
      <ErrorBanner msg={sp.error} />

      <Card className="mb-4">
        <form action={timesheetSaveAction} className="grid md:grid-cols-6 gap-2 items-end">
          <Field label="日期"><input name="work_date" type="date" required className="input" /></Field>
          <Field label="项目">
            <select name="project_id" required className="input">
              <option value="">无</option>
              {(projects ?? []).map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <Field label="任务">
            <select name="task_id" className="input">
              <option value="">无</option>
              {(tasks ?? []).map((t: any) => <option key={t.id} value={t.id}>{t.title}</option>)}
            </select>
          </Field>
          <Field label="工时(h) *"><input name="hours" type="number" step="0.5" required className="input" /></Field>
          <Field label="备注"><input name="note" className="input" /></Field>
          <div><button className="btn-primary">保存</button></div>
        </form>
      </Card>

      {rows.length === 0 ? <Empty text="本周未填报" /> : (
        <Table head={['日期', '项目', '任务', '工时', '备注']}>
          {rows.map((r: any) => (
            <tr key={r.id}>
              <td className="td">{r.work_date}</td>
              <td className="td">{(r as any).projects?.name ?? '-'}</td>
              <td className="td">{(r as any).tasks?.title ?? '-'}</td>
              <td className="td">{r.hours}</td>
              <td className="td text-xs text-slate-500">{r.note ?? ''}</td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
