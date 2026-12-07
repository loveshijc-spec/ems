import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { requirePerm } from '@/lib/session';
import { Card, PageHeader, Table, Empty, ErrorBanner, StatusBadge, DDate, Field } from '@/components/ui';
import { projectSaveAction } from '@/app/actions/projects';

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  const s = await requirePerm('proj.read');
  const sb = createClient();
  const [{ data: projects }, { data: members }] = await Promise.all([
    sb.from('projects').select('*, profiles(full_name)').order('created_at', { ascending: false }),
    sb.from('project_members').select('project_id, user_id, profiles(full_name)'),
  ]);
  const canAdmin = s.perms.includes('proj.admin');
  const people = await sb.from('profiles').select('id, full_name').eq('is_active', true);
  const memCount = (pid: string) => (members ?? []).filter((m: any) => m.project_id === pid).length;

  return (
    <div>
      <PageHeader title="项目" desc="项目 / 任务 / 里程碑 / 工时" />
      <ErrorBanner msg={sp.error} />

      {canAdmin && (
        <details className="mb-3">
          <summary className="cursor-pointer text-sm text-blue-600 mb-2">+ 新建项目</summary>
          <Card>
            <form action={projectSaveAction} className="grid md:grid-cols-6 gap-2 items-end">
              <Field label="项目名 *"><input name="name" required className="input" /></Field>
              <Field label="编号"><input name="code" className="input" placeholder="PRJ-2026-03" /></Field>
              <Field label="负责人">
                <select name="owner_id" className="input">
                  {(people.data ?? []).map((p: any) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
                </select>
              </Field>
              <Field label="开始"><input name="start_date" type="date" className="input" /></Field>
              <Field label="结束"><input name="end_date" type="date" className="input" /></Field>
              <div><button className="btn-primary">创建</button></div>
            </form>
          </Card>
        </details>
      )}

      {projects.length === 0 ? <Empty text="暂无项目" /> : (
        <Table head={['项目', '编号', '负责人', '成员数', '状态', '周期', '']}>
          {projects.map((p: any) => (
            <tr key={p.id}>
              <td className="td"><Link href={`/projects/${p.id}`} className="text-blue-600 hover:underline">{p.name}</Link></td>
              <td className="td text-xs">{p.code ?? '-'}</td>
              <td className="td">{(p as any).profiles?.full_name ?? '-'}</td>
              <td className="td">{memCount(p.id)}</td>
              <td className="td"><StatusBadge status={p.status} /></td>
              <td className="td text-xs"><DDate v={p.start_date} /> ~ <DDate v={p.end_date} /></td>
              <td className="td"><Link href={`/projects/${p.id}`} className="text-xs text-slate-400">看板</Link></td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
