import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { requirePerm } from '@/lib/session';
import { PageHeader, Card, ErrorBanner, DTime } from '@/components/ui';

export default async function AnnouncementDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  await requirePerm('ann.read');
  const sb = createClient();

  const { data: a } = await sb.from('announcements').select('*, profiles(full_name)').eq('id', id).maybeSingle();
  if (!a) notFound();

  // fn_announce_read 内部校验可见性并记录已读
  await sb.rpc('fn_announce_read', { p_id: id });

  const { data: depts } = await sb
    .from('org_units')
    .select('id, name')
    .in('id', ((a.target_dept_ids ?? []) as string[]).length ? (a.target_dept_ids as string[]) : ['00000000-0000-0000-0000-000000000000']);

  return (
    <div className="max-w-2xl">
      <PageHeader
        title={a.title}
        desc={`发布人：${(a as any).profiles?.full_name ?? '-'}${a.target_type === 'dept' && depts?.length ? ' · 范围：' + depts.map((d: any) => d.name).join('、') : ''}`}
        actions={<Link href="/announcements" className="btn-ghost">返回</Link>}
      />
      <ErrorBanner msg={sp.error} />
      <Card>
        {a.status !== 'published' && (
          <div className="mb-2 badge bg-amber-100 text-amber-700">状态：{a.status === 'draft' ? '草稿' : a.status}</div>
        )}
        <div className="text-xs text-slate-400 mb-3">发布时间：<DTime v={a.published_at} /></div>
        <article className="text-sm whitespace-pre-wrap leading-6">{a.content}</article>
      </Card>
    </div>
  );
}
