import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { requirePerm } from '@/lib/session';
import { PageHeader, Table, Empty, ErrorBanner, StatusBadge, Card, Field, DDate } from '@/components/ui';
import { announceSaveAction, announcePublishAction, announceWithdrawAction } from '@/app/actions/content';

export default async function Announcements({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  const s = await requirePerm('ann.read');
  const sb = createClient();
  const canAdmin = s.perms.includes('ann.admin');

  const [{ data: anns }, { data: depts }] = await Promise.all([
    sb.from('announcements').select('*, profiles(full_name)').order('created_at', { ascending: false }),
    sb.from('org_units').select('id, name').order('sort'),
  ]);

  return (
    <div>
      <PageHeader title="公告" desc="全员 / 部门定向通知" />
      <ErrorBanner msg={sp.error} />

      {canAdmin && (
        <details className="mb-3">
          <summary className="cursor-pointer text-sm text-blue-600 mb-2">+ 新建公告（存草稿）</summary>
          <Card>
            <form action={announceSaveAction} className="space-y-2">
              <Field label="标题 *"><input name="title" required className="input" /></Field>
              <Field label="正文 *"><textarea name="content" required rows={4} className="input" /></Field>
              <Field label="范围">
                <div className="flex gap-3 items-center flex-wrap">
                  <label className="flex items-center gap-1 text-sm">
                    <input type="radio" name="target_type" value="all" defaultChecked /> 全员
                  </label>
                  <label className="flex items-center gap-1 text-sm">
                    <input type="radio" name="target_type" value="dept" /> 指定部门：
                  </label>
                  {(depts ?? []).map((d: any) => (
                    <label key={d.id} className="flex items-center gap-1 text-xs">
                      <input type="checkbox" name="dept_ids" value={d.id} /> {d.name}
                    </label>
                  ))}
                </div>
              </Field>
              <button className="btn-primary">保存草稿</button>
            </form>
          </Card>
        </details>
      )}

      {anns.length === 0 ? <Empty /> : (
        <Table head={['标题', '范围', '状态', '发布人', '发布时间', '']}>
          {anns.map((a: any) => (
            <tr key={a.id}>
              <td className="td">
                <Link href={`/announcements/${a.id}`} className="text-blue-600 hover:underline">{a.title}</Link>
              </td>
              <td className="td text-xs">{a.target_type === 'all' ? '全员' : '指定部门'}</td>
              <td className="td"><StatusBadge status={a.status} /></td>
              <td className="td">{a.profiles?.full_name ?? '-'}</td>
              <td className="td text-xs"><DDate v={a.published_at} /></td>
              <td className="td">
                {canAdmin && a.status === 'draft' && (
                  <form action={announcePublishAction} className="inline">
                    <input type="hidden" name="id" value={a.id} />
                    <button className="text-xs text-green-600 hover:underline">发布</button>
                  </form>
                )}
                {canAdmin && a.status === 'published' && (
                  <form action={announceWithdrawAction} className="inline">
                    <input type="hidden" name="id" value={a.id} />
                    <button className="text-xs text-amber-600 hover:underline">下线</button>
                  </form>
                )}
              </td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
