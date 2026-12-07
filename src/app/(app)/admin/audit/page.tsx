import { createClient } from '@/lib/supabase/server';
import { requirePerm } from '@/lib/session';
import { PageHeader, Table, Empty, DTime } from '@/components/ui';

export default async function AdminAudit({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const sp = await searchParams;
  await requirePerm('audit.read');
  const sb = createClient();
  const page = Math.max(1, Number(sp.page ?? 1));
  const size = 50;

  const { data: logs, count } = await sb
    .from('audit_logs')
    .select('*, profiles(full_name)', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range((page - 1) * size, page * size - 1);

  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / size));

  return (
    <div>
      <PageHeader title="审计日志" desc={`共 ${total} 条 · 第 ${page}/${pages} 页`} />
      {logs.length === 0 ? <Empty /> : (
        <>
          <Table head={['时间', '操作人', '动作', '对象', 'IP', '变更摘要']}>
            {logs.map((l: any) => (
              <tr key={l.id}>
                <td className="td text-xs"><DTime v={l.created_at} /></td>
                <td className="td text-xs">{l.profiles?.full_name ?? l.user_id?.slice(0, 8) ?? '-'}</td>
                <td className="td text-xs"><code>{l.action}</code></td>
                <td className="td text-xs"><code>{l.object_type}{l.object_id ? ':' + String(l.object_id).slice(0, 8) : ''}</code></td>
                <td className="td text-xs">{l.ip ?? '-'}</td>
                <td className="td text-xs text-slate-500 max-w-60 truncate">
                  {l.after_data ? JSON.stringify(l.after_data) : l.before_data ? JSON.stringify(l.before_data) : ''}
                </td>
              </tr>
            ))}
          </Table>
          <div className="flex gap-2 mt-3 text-sm">
            {page > 1 && <a className="btn-ghost" href={`/admin/audit?page=${page - 1}`}>上一页</a>}
            {page < pages && <a className="btn-ghost" href={`/admin/audit?page=${page + 1}`}>下一页</a>}
          </div>
        </>
      )}
    </div>
  );
}
