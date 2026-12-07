import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { requireSession } from '@/lib/session';
import { Card, PageHeader, StatusBadge, Tabs, Table, Empty, DTime, ErrorBanner } from '@/components/ui';
import { ACTION_LABELS } from '@/core/approval';

export default async function ApprovalsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const tab = sp.tab ?? 'todo';
  const s = await requireSession();
  const sb = createClient();

  const base = sb.from('approval_requests').select(
    'id, type_code, title, status, current_node, submitted_at, finished_at, applicant_id, profiles!approval_requests_applicant_id_fkey(full_name), approval_types(name, icon)',
  );

  type Row = {
    id: string; type_code: string; title: string; status: string; submitted_at: string;
    finished_at: string | null; profiles: { full_name: string } | null;
    approval_types: { name: string; icon: string } | null;
  };

  let rows: Row[] = [];
  if (tab === 'todo') {
    const { data } = await sb
      .from('approval_tasks')
      .select('request_id, created_at, approval_requests!approval_tasks_request_id_fkey(id, type_code, title, status, submitted_at, applicant_id, profiles!approval_requests_applicant_id_fkey(full_name), approval_types(name, icon))')
      .eq('assignee_id', s.userId)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });
    rows = (data ?? []).map((t: any) => ({ ...t.approval_requests }));
  } else if (tab === 'cc') {
    const { data } = await sb
      .from('approval_ccs')
      .select('request_id, read_at, approval_requests!approval_ccs_request_id_fkey(id, type_code, title, status, submitted_at, applicant_id, profiles!approval_requests_applicant_id_fkey(full_name), approval_types(name, icon))')
      .eq('user_id', s.userId)
      .order('created_at', { ascending: false });
    rows = (data ?? []).map((t: any) => ({ ...t.approval_requests }));
  } else {
    const q = base.eq('applicant_id', s.userId).order('submitted_at', { ascending: false }).limit(100);
    if (tab === 'sent') {
      const { data } = await q;
      rows = (data as any) ?? [];
    } else {
      const { data } = await q.in('status', ['approved', 'rejected']);
      rows = (data as any) ?? [];
    }
  }

  return (
    <div>
      <PageHeader
        title="审批中心"
        desc="待办 / 我发起的 / 抄送我的 / 已办结"
        actions={
          s.perms.includes('appr.submit') ? (
            <Link href="/approvals/new" className="btn-primary">发起审批</Link>
          ) : null
        }
      />
      <ErrorBanner msg={sp.error} />
      <Tabs
        base="/approvals"
        current={tab}
        tabs={[
          { key: 'todo', label: `待我审批` },
          { key: 'sent', label: '我发起的' },
          { key: 'cc', label: '抄送我的' },
          { key: 'done', label: '已办结' },
        ]}
      />
      {rows.length === 0 ? (
        <Empty text="暂无审批单" />
      ) : (
        <Table head={['类型', '标题', '发起人', '状态', '提交时间', '']}>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="td whitespace-nowrap">{r.approval_types?.icon} {r.approval_types?.name ?? r.type_code}</td>
              <td className="td">
                <Link href={`/approvals/${r.id}`} className="text-blue-600 hover:underline">{r.title}</Link>
              </td>
              <td className="td">{r.profiles?.full_name ?? '-'}</td>
              <td className="td"><StatusBadge status={r.status} /></td>
              <td className="td"><DTime v={r.submitted_at} /></td>
              <td className="td">
                <Link href={`/approvals/${r.id}`} className="text-xs text-slate-500 hover:underline">{ACTION_LABELS['comment'] ? '查看' : '查看'}</Link>
              </td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
