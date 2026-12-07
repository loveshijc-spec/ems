'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { requireSession, requirePerm, audit } from '@/lib/session';
import { getClientIp } from '@/lib/ip';

async function errBack(back: string, e: unknown): Promise<never> {
  const msg = e instanceof Error ? e.message : String(e);
  redirect(`${back}${back.includes('?') ? '&' : '?'}error=${encodeURIComponent(msg)}`);
}

export async function submitApprovalAction(formData: FormData) {
  const s = await requirePerm('appr.submit');
  const sb = createClient();
  const type = String(formData.get('type') ?? '');
  const title = String(formData.get('title') ?? '').trim();
  const form: Record<string, unknown> = {};
  for (const [k, v] of formData.entries()) {
    if (k.startsWith('f__')) form[k.slice(3)] = typeof v === 'string' ? v.trim() : v;
  }
  const ccEmails = String(formData.get('cc') ?? '')
    .split(/[,;，；\s]+/)
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
  let ccIds: string[] | null = null;
  if (ccEmails.length) {
    const { data } = await sb.from('profiles').select('id').in('email', ccEmails);
    ccIds = data?.map((d) => d.id) ?? null;
    if (!ccIds?.length) await errBack('/approvals/new', new Error('抄送人邮箱未找到对应员工'));
  }
  const files = formData.getAll('files').filter((f): f is File => f instanceof File && f.size > 0);

  let reqId: string;
  try {
    const { data, error } = await sb.rpc('fn_submit_approval', {
      p_type: type,
      p_title: title,
      p_form: form,
      p_cc: ccIds,
      p_att: null,
      p_related: null,
    });
    if (error) throw new Error(error.message);
    reqId = data as string;
    for (const f of files) {
      const path = `${reqId}/${Date.now()}-${f.name}`;
      const up = await sb.storage.from('attachments').upload(path, f);
      if (up.error) throw new Error(`附件上传失败：${up.error.message}`);
      await sb.rpc('fn_create_attachment', {
        p_bucket: 'attachments',
        p_path: path,
        p_name: f.name,
        p_size: f.size,
        p_ctype: f.type || 'application/octet-stream',
        p_owner_type: 'approval',
        p_owner_id: reqId,
      });
    }
    await audit('approval.submit', 'approval_request', reqId, null, { type, title });
  } catch (e) {
    await errBack(`/approvals/new?type=${type}`, e);
  }
  revalidatePath('/approvals');
  revalidatePath('/dashboard');
  redirect(`/approvals/${reqId}`);
}

export async function actApprovalAction(formData: FormData) {
  const s = await requirePerm('appr.approve');
  const sb = createClient();
  const id = String(formData.get('request_id') ?? '');
  const action = String(formData.get('action') ?? '');
  const comment = String(formData.get('comment') ?? '') || null;
  const target = String(formData.get('target') ?? '') || null;
  const back = `/approvals/${id}`;
  try {
    const { error } = await sb.rpc('fn_act_approval', {
      p_request: id,
      p_action: action,
      p_comment: comment,
      p_target: target,
      p_ip: getClientIp(),
    });
    if (error) throw new Error(error.message);
    await audit(`approval.${action}`, 'approval_request', id, null, { comment, target });
  } catch (e) {
    await errBack(back, e);
  }
  revalidatePath(back);
  revalidatePath('/approvals');
  revalidatePath('/dashboard');
}

export async function withdrawApprovalAction(formData: FormData) {
  const s = await requireSession();
  const sb = createClient();
  const id = String(formData.get('request_id') ?? '');
  try {
    const { error } = await sb.rpc('fn_withdraw_approval', { p_request: id, p_ip: getClientIp() });
    if (error) throw new Error(error.message);
    await audit('approval.withdraw', 'approval_request', id, null, null);
  } catch (e) {
    await errBack(`/approvals/${id}`, e);
  }
  revalidatePath('/approvals');
  revalidatePath(`/approvals/${id}`);
}

export async function commentApprovalAction(formData: FormData) {
  const s = await requireSession();
  const sb = createClient();
  const id = String(formData.get('request_id') ?? '');
  const comment = String(formData.get('comment') ?? '').trim();
  if (!comment) redirect(`/approvals/${id}?error=${encodeURIComponent('评论不能为空')}`);
  try {
    const { error } = await sb.rpc('fn_comment_approval', { p_request: id, p_comment: comment, p_ip: getClientIp() });
    if (error) throw new Error(error.message);
    await audit('approval.comment', 'approval_request', id, null, { comment });
  } catch (e) {
    await errBack(`/approvals/${id}`, e);
  }
  revalidatePath(`/approvals/${id}`);
}
