import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { requirePerm } from '@/lib/session';
import { PageHeader, Card, ErrorBanner, StatusBadge, Field } from '@/components/ui';
import { kbSaveAction } from '@/app/actions/content';

export default async function KbArticle({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; v?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const s = await requirePerm('kb.read');
  const sb = createClient();
  const canWrite = s.perms.includes('kb.write');

  const { data: a } = await sb.from('kb_articles').select('*, kb_categories(name), profiles(full_name)').eq('id', id).maybeSingle();
  if (!a) notFound();

  const { data: versions } = await sb.from('kb_versions').select('version, title, created_at, profiles(full_name)').eq('article_id', id).order('version', { ascending: false });
  const v = Number(sp.v ?? 0) || a.current_version;
  const { data: ver } = await sb.from('kb_versions').select('title, content, created_at').eq('article_id', id).eq('version', v).maybeSingle();
  const { data: cats } = await sb.from('kb_categories').select('id, name').order('sort');

  return (
    <div className="max-w-3xl">
      <PageHeader
        title={ver?.title ?? a.title}
        desc={`${a.kb_categories?.name ?? ''} · v${v}${v !== a.current_version ? `（历史版本，当前 v${a.current_version}）` : ''} · ${(a as any).profiles?.full_name ?? ''}`}
        actions={<Link href="/kb" className="btn-ghost">返回</Link>}
      />
      <ErrorBanner msg={sp.error} />

      {versions && versions.length > 1 && (
        <div className="flex gap-1.5 mb-3 flex-wrap text-xs">
          {versions.map((vv: any) => (
            <Link key={vv.version} href={`/kb/${id}?v=${vv.version}`} className={`px-2 py-1 rounded ${vv.version === v ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
              v{vv.version} · {String(vv.created_at).slice(0, 10)}
            </Link>
          ))}
        </div>
      )}

      <Card className="mb-4">
        <div className="flex items-center gap-2 mb-2 text-xs text-slate-400">
          <StatusBadge status={a.status} />
          <span>更新：{String(ver?.created_at ?? a.updated_at).slice(0, 16).replace('T', ' ')}</span>
        </div>
        <article className="text-sm whitespace-pre-wrap leading-6">{ver?.content ?? ''}</article>
      </Card>

      {canWrite && (
        <Card>
          <div className="text-sm font-medium mb-2">修订（保存为新版本）</div>
          <form action={kbSaveAction} className="space-y-2">
            <input type="hidden" name="id" value={a.id} />
            <input type="hidden" name="category_id" value={a.category_id} />
            <Field label="标题"><input name="title" defaultValue={a.title} className="input" /></Field>
            <Field label="正文"><textarea name="content" defaultValue={ver?.content ?? ''} rows={8} className="input" /></Field>
            <Field label="状态">
              <select name="status" defaultValue={a.status} className="input">
                <option value="draft">草稿</option>
                <option value="published">发布</option>
              </select>
            </Field>
            <button className="btn-primary">保存新版本</button>
          </form>
        </Card>
      )}
    </div>
  );
}
