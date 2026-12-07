import { createClient } from '@/lib/supabase/server';
import { requirePerm } from '@/lib/session';
import { PageHeader, Card, Table, Empty, ErrorBanner, Field, StatusBadge } from '@/components/ui';
import { taskCreateAction, taskMoveAction } from '@/app/actions/projects';

export default async function MyTasks({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  const s = await requirePerm('proj.read');
  const sb = createClient();
  const [{ data: tasks }, { data: projects }, { data: people }] = await Promise.all([
    sb.from('tasks').select('*, projects(name), milestones(name)').eq('assignee_id', s.userId).order('due_date'),
    sb.from('projects').select('id, name'),
    sb.from('profiles').select('id, full_name').eq('is_active', true),
  ]);
  const canWrite = s.perms.includes('proj.write');

  return (
    <div>
      <PageHeader title="我的任务" desc="按截止日期排序" />
      <ErrorBanner msg={sp.error} />

      <div className="mb-4">
        {tasks.length === 0 ? <Empty text="暂无任务" /> : (
          <Table head={['任务', '项目', '状态', '优先级', '期限', '操作']}>
            {tasks.map((t: any) => (
              <tr key={t.id}>
                <td className="td">{t.title}{(t as any).milestones?.name ? <span className="text-xs text-slate-400"> · {t.milestones.name}</span> : null}</td>
                <td className="td">{(t as any).projects?.name ?? '-'}</td>
                <td className="td"><StatusBadge status={t.status} /></td>
                <td className="td"><StatusBadge status={t.priority} /></td>
                <td className="td">{t.due_date ?? '-'}</td>
                <td className="td">
                  {canWrite && t.status !== 'done' && (
                    <form action={taskMoveAction} className="flex gap-2">
                      <input type="hidden" name="id" value={t.id} />
                      <input type="hidden" name="back" value="/tasks" />
                      <button name="status" value={t.status === 'todo' ? 'doing' : 'done'} className="text-xs text-blue-600 hover:underline">
                        {t.status === 'todo' ? '开始' : '完成'}
                      </button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </div>

      {canWrite && (
        <Card>
          <div className="text-sm font-medium mb-2">快速新建任务（指派给自己）</div>
          <form action={taskCreateAction} className="grid md:grid-cols-5 gap-2 items-end">
            <input type="hidden" name="back" value="/tasks" />
            <input type="hidden" name="assignee_id" value={s.userId} />
            <Field label="标题 *"><input name="title" required className="input" /></Field>
            <Field label="项目">
              <select name="project_id" required className="input">
                <option value="">无</option>
                {(projects ?? []).map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>
            <Field label="优先级">
              <select name="priority" className="input">
                <option value="low">低</option><option value="medium">中</option>
                <option value="high">高</option><option value="urgent">紧急</option>
              </select>
            </Field>
            <Field label="期限"><input name="due_date" type="date" className="input" /></Field>
            <div><button className="btn-primary">创建</button></div>
          </form>
        </Card>
      )}
    </div>
  );
}
