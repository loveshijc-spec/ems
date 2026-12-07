import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { requirePerm } from '@/lib/session';
import { Card, PageHeader, ErrorBanner, StatusBadge, DDate, Empty, Field } from '@/components/ui';
import { taskCreateAction, taskMoveAction, memberAddAction } from '@/app/actions/projects';

const COLS = [
  { key: 'todo', label: '待办' },
  { key: 'doing', label: '进行中' },
  { key: 'blocked', label: '受阻' },
  { key: 'done', label: '完成' },
];

export default async function ProjectDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const s = await requirePerm('proj.read');
  const sb = createClient();

  const { data: p } = await sb.from('projects').select('*, profiles(full_name)').eq('id', id).maybeSingle();
  if (!p) notFound();

  const [tasksRes, milesRes, membersRes, peopleRes] = await Promise.all([
    sb.from('tasks').select('*, profiles!tasks_assignee_id_fkey(full_name), milestones(name)').eq('project_id', id).order('created_at'),
    sb.from('milestones').select('*').eq('project_id', id).order('due_date'),
    sb.from('project_members').select('*, profiles(full_name)').eq('project_id', id),
    sb.from('profiles').select('id, full_name').eq('is_active', true),
  ]);

  const canWrite = s.perms.includes('proj.write');
  const tasks = tasksRes.data ?? [];

  return (
    <div>
      <PageHeader
        title={p.name}
        desc={`${p.code ?? ''} · 负责人：${(p as any).profiles?.full_name ?? '-'}${p.start_date ?? ''} ~ ${p.end_date ?? ''}`}
        actions={<Link href="/projects" className="btn-ghost">返回</Link>}
      />
      <ErrorBanner msg={sp.error} />

      <div className="grid md:grid-cols-4 gap-3 mb-4">
        {COLS.map((col) => {
          const list = tasks.filter((t: any) => t.status === col.key);
          return (
            <Card key={col.key} className="!p-3">
              <div className="text-xs text-slate-500 mb-2 flex justify-between">
                <span>{col.label}</span><span>{list.length}</span>
              </div>
              <div className="space-y-2">
                {list.map((t: any) => (
                  <div key={t.id} className="border border-slate-100 rounded p-2 text-sm">
                    <div className="flex items-center gap-1.5">
                      <StatusBadge status={t.priority} />
                      <span className="truncate">{t.title}</span>
                    </div>
                    <div className="text-xs text-slate-400 mt-1">
                      {(t as any).profiles?.full_name ?? '未指派'} · 期限 {t.due_date ?? '-'}
                      {(t as any).milestones?.name ? ` · ${t.milestones.name}` : ''}
                    </div>
                    {canWrite && (
                      <div className="flex gap-1.5 mt-1.5 text-xs">
                        {COLS.filter((c) => c.key !== col.key).map((c) => (
                          <form action={taskMoveAction} key={c.key}>
                            <input type="hidden" name="id" value={t.id} />
                            <input type="hidden" name="status" value={c.key} />
                            <input type="hidden" name="back" value={`/projects/${id}`} />
                            <button className="text-slate-400 hover:text-blue-600">{c.label}</button>
                          </form>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                {list.length === 0 && <div className="text-xs text-slate-300 text-center py-2">空</div>}
              </div>
            </Card>
          );
        })}
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <div className="text-sm font-medium mb-2">里程碑</div>
          {milesRes.data?.length ? (
            <ul className="text-sm space-y-1.5">
              {milesRes.data.map((m: any) => (
                <li key={m.id} className="flex items-center gap-2">
                  <StatusBadge status={m.status} />
                  <span>{m.name}</span>
                  <span className="text-xs text-slate-400 ml-auto">期限 <DDate v={m.due_date} /></span>
                </li>
              ))}
            </ul>
          ) : <Empty text="暂无里程碑" />}
        </Card>
        <Card>
          <div className="text-sm font-medium mb-2">成员（{membersRes.data?.length ?? 0}）</div>
          <div className="text-sm">
            {membersRes.data?.map((m: any) => `${(m as any).profiles?.full_name ?? '?'}（${m.role_in_project}）`).join('、')}
          </div>
          {canWrite && (
            <form action={memberAddAction} className="grid grid-cols-3 gap-2 mt-3 items-end">
              <input type="hidden" name="project_id" value={id} />
              <Field label="添加成员">
                <select name="user_id" required className="input">
                  {(peopleRes.data ?? []).map((u: any) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
                </select>
              </Field>
              <Field label="角色"><input name="role_in_project" className="input" defaultValue="成员" /></Field>
              <div><button className="btn-ghost">加入</button></div>
            </form>
          )}
        </Card>
      </div>

      {canWrite && (
        <Card className="mt-4">
          <div className="text-sm font-medium mb-2">新建任务</div>
          <form action={taskCreateAction} className="grid md:grid-cols-6 gap-2 items-end">
            <input type="hidden" name="project_id" value={id} />
            <input type="hidden" name="back" value={`/projects/${id}`} />
            <Field label="标题 *"><input name="title" required className="input" /></Field>
            <Field label="指派">
              <select name="assignee_id" className="input">
                <option value="">未指派</option>
                {(peopleRes.data ?? []).map((u: any) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
              </select>
            </Field>
            <Field label="优先级">
              <select name="priority" className="input">
                <option value="low">低</option><option value="medium">中</option>
                <option value="high">高</option><option value="urgent">紧急</option>
              </select>
            </Field>
            <Field label="期限"><input name="due_date" type="date" className="input" /></Field>
            <div className="md:col-span-2"><button className="btn-primary">创建</button></div>
          </form>
        </Card>
      )}
    </div>
  );
}
