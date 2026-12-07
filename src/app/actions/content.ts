'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { requirePerm, audit } from '@/lib/session';
import { getClientIp } from '@/lib/ip';

async function errBack(back: string, e: unknown): Promise<never> {
  const msg = e instanceof Error ? e.message : String(e);
  redirect(`${back}${back.includes('?') ? '&' : '?'}error=${encodeURIComponent(msg)}`);
}

export async function announceSaveAction(formData: FormData) {
  const s = await requirePerm('ann.admin');
  const sb = createClient();
  const vals = {
    title: String(formData.get('title') ?? '').trim(),
    content: String(formData.get('content') ?? '').trim(),
    target_type: String(formData.get('target_type') ?? 'all'),
    target_dept_ids: formData.getAll('dept_ids').map(String).filter(Boolean),
    status: 'draft',
    created_by: s.userId,
  };
  if (!vals.title || !vals.content) await errBack('/announcements', new Error('标题与正文必填'));
  try {
    const { data, error } = await sb.from('announcements').insert({ ...vals, company_id: (await sb.rpc('fn_company_id')).data }).select('id').single();
    if (error) throw new Error(error.message);
    await audit('ann.create', 'announcement', data!.id, null, vals);
  } catch (e) {
    await errBack('/announcements', e);
  }
  revalidatePath('/announcements');
}

export async function announcePublishAction(formData: FormData) {
  await requirePerm('ann.admin');
  const sb = createClient();
  const id = String(formData.get('id') ?? '');
  try {
    const { error } = await sb.rpc('fn_announce_publish', { p_id: id, p_ip: getClientIp() });
    if (error) throw new Error(error.message);
    await audit('ann.publish', 'announcement', id, { status: 'draft' }, { status: 'published' });
  } catch (e) {
    await errBack('/announcements', e);
  }
  revalidatePath('/announcements');
  revalidatePath('/dashboard');
}

export async function announceWithdrawAction(formData: FormData) {
  await requirePerm('ann.admin');
  const sb = createClient();
  const id = String(formData.get('id') ?? '');
  try {
    const { error } = await sb.rpc('fn_announce_withdraw', { p_id: id, p_ip: getClientIp() });
    if (error) throw new Error(error.message);
    await audit('ann.withdraw', 'announcement', id, { status: 'published' }, { status: 'draft' });
  } catch (e) {
    await errBack('/announcements', e);
  }
  revalidatePath('/announcements');
}

export async function kbSaveAction(formData: FormData) {
  await requirePerm('kb.write');
  const sb = createClient();
  const id = String(formData.get('id') ?? '') || null;
  const title = String(formData.get('title') ?? '').trim();
  const content = String(formData.get('content') ?? '').trim();
  const status = String(formData.get('status') ?? 'draft');
  const category = String(formData.get('category_id') ?? '');
  if (!title || !content || !category) await errBack('/kb', new Error('分类、标题与正文必填'));
  let newId: string;
  try {
    const { data, error } = await sb.rpc('fn_kb_save', {
      p_category: category,
      p_title: title,
      p_content: content,
      p_status: status,
      p_article: id,
      p_ip: getClientIp(),
    });
    if (error) throw new Error(error.message);
    newId = String(data);
    await audit('kb.save', 'kb_article', newId, null, { title, status });
  } catch (e) {
    await errBack('/kb', e);
  }
  revalidatePath('/kb');
  redirect(`/kb/${newId}`);
}
