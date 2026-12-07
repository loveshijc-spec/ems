'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { requirePerm, audit } from '@/lib/session';

async function errBack(back: string, e: unknown): Promise<never> {
  const msg = e instanceof Error ? e.message : String(e);
  redirect(`${back}${back.includes('?') ? '&' : '?'}error=${encodeURIComponent(msg)}`);
}

export async function jobSaveAction(formData: FormData) {
  const s = await requirePerm('recruit.admin');
  const sb = createClient();
  const back = '/recruit';
  const vals = {
    title: String(formData.get('title') ?? '').trim(),
    dept_id: String(formData.get('dept_id') ?? '') || null,
    headcount: Number(formData.get('headcount') ?? 1),
    requirements: String(formData.get('requirements') ?? '') || null,
    status: 'open',
    created_by: s.userId,
  };
  if (!vals.title) await errBack(back, new Error('职位名称必填'));
  try {
    const { error } = await sb.from('jobs').insert({ ...vals, company_id: (await sb.rpc('fn_company_id')).data });
    if (error) throw new Error(error.message);
    await audit('recruit.job_create', 'job', null, null, vals);
  } catch (e) {
    await errBack(back, e);
  }
  revalidatePath(back);
}

export async function candidateSaveAction(formData: FormData) {
  const s = await requirePerm('recruit.admin');
  const sb = createClient();
  const back = '/recruit';
  const vals = {
    job_id: String(formData.get('job_id') ?? ''),
    name: String(formData.get('name') ?? '').trim(),
    phone: String(formData.get('phone') ?? '') || null,
    email: String(formData.get('email') ?? '') || null,
    source: String(formData.get('source') ?? '') || null,
    stage: 'new',
    owner_id: s.userId,
  };
  if (!vals.job_id || !vals.name) await errBack(back, new Error('职位与姓名必填'));
  try {
    const { error } = await sb.from('candidates').insert({ ...vals, company_id: (await sb.rpc('fn_company_id')).data });
    if (error) throw new Error(error.message);
    await audit('recruit.candidate_create', 'candidate', null, null, { name: vals.name });
  } catch (e) {
    await errBack(back, e);
  }
  revalidatePath(back);
}

export async function candidateMoveAction(formData: FormData) {
  await requirePerm('recruit.admin');
  const sb = createClient();
  const id = String(formData.get('id') ?? '');
  const stage = String(formData.get('stage') ?? '');
  try {
    const { error } = await sb.from('candidates').update({ stage }).eq('id', id);
    if (error) throw new Error(error.message);
    await audit('recruit.candidate_move', 'candidate', id, null, { stage });
  } catch (e) {
    await errBack('/recruit', e);
  }
  revalidatePath('/recruit');
}
