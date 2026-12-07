import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sb = createClient();
  const { data: att } = await sb
    .from('attachments')
    .select('bucket, path, name, content_type')
    .eq('id', id)
    .maybeSingle();
  if (!att) return NextResponse.json({ error: '不存在' }, { status: 404 });
  // RLS 已在 attachments select 上校验可见性；无权者拿不到该行
  const { data: signed } = await sb.storage.from(att.bucket).createSignedUrl(att.path, 60);
  if (!signed) return NextResponse.json({ error: '签名失败' }, { status: 403 });
  return NextResponse.redirect(signed.signedUrl, 302);
}
