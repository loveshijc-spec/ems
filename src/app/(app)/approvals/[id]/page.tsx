import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { requireSession } from '@/lib/session';
import { Card, PageHeader, StatusBadge, DTime, ErrorBanner, Table, Empty } from '@/components/ui';
import { actApprovalAction, withdrawApprovalAction, commentApprovalAction } from '@/app/actions/approvals';
import { ACTION_LABELS, progressOf } from '@/core/approval';

export default async function ApprovalDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const s = await requireSession();
  const sb = createClient();

  const { data: r } = await sb
    .from('approval_requests')
    .select(
      '*, profiles!approval_requests_applicant_id_fkey(full_name, email), approval_types(name, icon, form_schema)',
    )
    .eq('id', id)
    .maybeSingle();
  if (!r) notFound();

  const [nodesRes, tasksRes, actionsRes, ccsRes, attsRes, usersRes] = await Promise.all([
    sb.from('approval_nodes').select('*').eq('request_id', id).order('idx'),
    sb.from('approval_tasks').select('*, profiles!approval_tasks_assignee_id_fkey(full_name)').eq('request_id', id).order('created_at'),
    sb.from('approval_actions').select('*, profiles!approval_actions_actor_id_fkey(full_name)').eq('request_id', id).order('created_at'),
    sb.from('approval_ccs').select('*, profiles!approval_ccs_user_id_fkey(full_name, email)').eq('request_id', id),
    sb.from('attachments').select('id, name, size, created_at').eq('owner_type', 'approval').eq('owner_id', id),
    sb.from('profiles').select('id, full_name').eq('is_active', true),
  ]);

  const nodes = nodesRes.data ?? [];
  const tasks = tasksRes.data ?? [];
  const actions = actionsRes.data ?? [];
  const ccs = ccsRes.data ?? [];
  const atts = attsRes.data ?? [];
  const users = usersRes.data ?? [];

  const myTask = tasks.find(
    (t: any) => t.assignee_id === s.userId && t.status === 'pending' && r.status === 'pending',
  );
  const isMine = (r as any).applicant_id === s.userId;
  const myCc = ccs.find((c: any) => c.user_id === s.userId && !c.read_at);
  if (myCc) {
    sb.from('approval_ccs').update({ read_at: new Date().toISOString() }).eq('id', (myCc as any).id).then(
      () => {},
      () => {},
    );
  }

  const form = (r as any).form_data ?? {};
  const schema = ((r as any).approval_types?.form_schema ?? []) as { key: string; label: string; type: string }[];
  const prog = progressOf(nodes as any, (r as any).current_node);

  return (
    <div className="max-w-2xl">
      <PageHeader
        title={`${(r as any).approval_types?.icon ?? ''} ${(r as any).title}`}
        desc={`${(r as any).approval_types?.name ?? ''} · 发起人：${(r as any).profiles?.full_name ?? ''}`}
        actions={<Link href="/approvals" className="btn-ghost">返回列表</Link>}
      />
      <ErrorBanner msg={sp.error} />

      <Card className="mb-4">
        <div className="flex items-center justify-between mb-3">
          <StatusBadge status={(r as any).status} />
          <span className="text-xs text-slate-500">
            节点进度 {prog.done}/{prog.total}
            {prog.currentName && r.status === 'pending' ? ` · 当前：${prog.currentName}` : ''}
          </span>
        </div>
        <dl className="grid grid-cols-2 gap-y-2 text-sm">
          {schema.map((f) => (
            <div key={f.key} className="contents">
              <dt className="text-slate-400">{f.label}</dt>
              <dd className="text-right break-all">{String(form[f.key] ?? '-')}</dd>
            </div>
          ))}
          <dt className="text-slate-400">提交时间</dt>
          <dd className="text-right"><DTime v={(r as any).submitted_at} /></dd>
          {(r as any).finished_at && (
            <>
              <dt className="text-slate-400">办结时间</dt>
              <dd className="text-right"><DTime v={(r as any).finished_at} /></dd>
            </>
          )}
          {(r as any).result_note && (
            <>
              <dt className="text-slate-400">结论</dt>
              <dd className="text-right">{(r as any).result_note}</dd>
            </>
          )}
        </dl>
      </Card>

      {atts.length > 0 && (
        <Card className="mb-4">
          <div className="text-sm font-medium mb-2">附件</div>
          <ul className="text-sm space-y-1">
            {atts.map((a: any) => (
              <li key={a.id}>
                <a href={`/api/files/${a.id}`} className="text-blue-600 hover:underline">
                  {a.name}（{(a.size / 1024).toFixed(1)}KB）
                </a>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="mb-4">
        <div className="text-sm font-medium mb-2">审批节点</div>
        {nodes.length === 0 ? <Empty text="无节点" /> : (
          <ul className="space-y-2">
            {nodes.map((n: any) => {
              const nts = tasks.filter((t: any) => t.node_id === n.id);
              return (
                <li key={n.id} className="flex items-center gap-2 text-sm">
                  <StatusBadge status={n.status} />
                  <span className="font-medium">{n.idx + 1}. {n.name}</span>
                  <span className="text-xs text-slate-400">
                    {nts.map((t: any) => `${t.profiles?.full_name ?? '?'}(${t.status})`).join('、') || '未分配'}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card className="mb-4">
        <div className="text-sm font-medium mb-2">流转记录</div>
        {actions.length === 0 ? <Empty /> : (
          <ul className="space-y-2 text-sm">
            {actions.map((a: any) => (
              <li key={a.id} className="flex gap-2 items-baseline">
                <DTime v={a.created_at} />
                <span className="font-medium">{a.profiles?.full_name ?? '-'}</span>
                <span className="badge bg-slate-100 text-slate-600">{ACTION_LABELS[a.action] ?? a.action}</span>
                {a.comment ? <span className="text-slate-600">{a.comment}</span> : null}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {ccs.length > 0 && (
        <Card className="mb-4">
          <div className="text-sm font-medium mb-2">抄送</div>
          <div className="text-sm text-slate-600">{ccs.map((c: any) => c.profiles?.full_name ?? '-').join('、')}</div>
        </Card>
      )}

      {myTask && (
        <Card className="mb-4 border-blue-300">
          <div className="text-sm font-medium mb-2 text-blue-700">你的待办：{myTask.node_name ?? nodes.find((n: any) => n.id === (myTask as any).node_id)?.name ?? '审批'}</div>
          <form action={actApprovalAction} className="space-y-2">
            <input type="hidden" name="request_id" value={id} />
            <input name="comment" className="input" placeholder="审批意见（可留空）" />
            <div className="flex gap-2 flex-wrap">
              <button name="action" value="agree" className="btn-primary">同意</button>
              <button name="action" value="reject" className="btn-danger">驳回</button>
            </div>
          </form>
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-slate-500">转办 / 加签</summary>
            <form action={actApprovalAction} className="mt-2 space-y-2">
              <input type="hidden" name="request_id" value={id} />
              <select name="target" required className="input">
                <option value="" disabled>选择目标同事</option>
                {users.filter((u: any) => u.id !== s.userId).map((u: any) => (
                  <option key={u.id} value={u.id}>{u.full_name}</option>
                ))}
              </select>
              <input name="comment" className="input" placeholder="原因（可留空）" />
              <div className="flex gap-2">
                <button name="action" value="transfer" className="btn-ghost">转办</button>
                <button name="action" value="addsign" className="btn-ghost">加签（在我之后）</button>
              </div>
            </form>
          </details>
        </Card>
      )}

      <Card>
        <form action={commentApprovalAction} className="space-y-2">
          <input type="hidden" name="request_id" value={id} />
          <input name="comment" className="input" placeholder="添加评论（知会/补充说明）" />
          <button className="btn-ghost">评论</button>
        </form>
        {isMine && r.status === 'pending' && (
          <form action={withdrawApprovalAction} className="mt-3">
            <input type="hidden" name="request_id" value={id} />
            <button className="text-xs text-red-500 hover:underline">撤回此申请</button>
          </form>
        )}
      </Card>
    </div>
  );
}
