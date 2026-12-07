import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { requirePerm } from '@/lib/session';
import { PageHeader, Card, Table, Empty, ErrorBanner, StatusBadge, Field } from '@/components/ui';
import { kbSaveAction } from '@/app/actions/content';

export default async function KbPage({ searchParams }: { searchParams: Promise<{ error?: string; cat?: string }> }) {
  const sp = await searchParams;
  const s = await requirePerm('kb.read');
  const sb = createClient();
  const canWrite = s.perms.includes('kb.write');

  const [{ data: cats }, { data: arts }] = await Promise.all([
    sb.from('kb_categories').select('*').order('sort'),
    sb.from('kb_articles').select('*, kb_categories(name), profiles(full_name)').order('updated_at', { ascending: false }),
  ]);

  const cat = sp.cat ?? null;
  const filtered = cat ? arts.filter((a: any) => a.category_id === cat) : arts;

  return (
    <div>
      <PageHeader title="知识库" desc="分类 / 版本化文章" />
      <ErrorBanner msg={sp.error} />

      <div className="flex gap-2 mb-3 flex-wrap text-sm">
        <Link href="/kb" className={`px-3 py-1.5 rounded ${!cat ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200'}`}>全部</Link>
        {(cats ?? []).map((c: any) => (
          <Link key={c.id} href={`/kb?cat=${c.id}`} className={`px-3 py-1.5 rounded ${cat === c.id ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200'}`}>{c.name}</Link>
        ))}
      </div>

      {canWrite && (
        <details className="mb-3">
          <summary className="cursor-pointer text-sm text-blue-600 mb-2">+ 写文章</summary>
          <Card>
            <form action={kbSaveAction} className="space-y-2">
              <Field label="分类">
                <select name="category_id" required className="input">
                  {(cats ?? []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
              <Field label="标题 *"><input name="title" required className="input" /></Field>
              <Field label="正文 *"><textarea name="content" required rows={6} className="input" /></Field>
              <Field label="状态">
                <select name="status" className="input">
                  <option value="draft">草稿</option>
                  <option value="published">发布</option>
                </select>
              </Field>
              <button className="btn-primary">保存</button>
            </form>
          </Card>
        </details>
      )}

      {filtered.length === 0 ? <Empty text="暂无文章" /> : (
        <Table head={['标题', '分类', '版本', '状态', '作者', '更新时间']}>
          {filtered.map((a: any) => (
            <tr key={a.id}>
              <td className="td"><Link href={`/kb/${a.id}`} className="text-blue-600 hover:underline">{a.title}</Link></td>
              <td className="td">{a.kb_categories?.name ?? '-'}</td>
              <td className="td">v{a.current_version}</td>
              <td className="td"><StatusBadge status={a.status} /></td>
              <td className="td">{a.profiles?.full_name ?? '-'}</td>
              <td className="td text-xs">{String(a.updated_at ?? '').slice(0, 16).replace('T', ' ')}</td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
