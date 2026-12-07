'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { requirePerm, audit, getSession } from '@/lib/session';

async function errBack(back: string, e: unknown): Promise<never> {
  const msg = e instanceof Error ? e.message : String(e);
  redirect(`${back}${back.includes('?') ? '&' : '?'}error=${encodeURIComponent(msg)}`);
}

export async function customerSaveAction(formData: FormData) {
  const s = await requirePerm('crm.write');
  const sb = createClient();
  const id = String(formData.get('id') ?? '') || null;
  const vals = {
    name: String(formData.get('name') ?? '').trim(),
    industry: String(formData.get('industry') ?? '') || null,
    source: String(formData.get('source') ?? '') || null,
    status: String(formData.get('status') ?? 'active'),
    remark: String(formData.get('remark') ?? '') || null,
  };
  const back = '/crm';
  if (!vals.name) await errBack(back, new Error('客户名称必填'));
  try {
    let err;
    if (id) {
      ({ error: err } = await sb.from('customers').update(vals).eq('id', id));
    } else {
      ({ error: err } = await sb.from('customers').insert({ ...vals, company_id: (await sb.rpc('fn_company_id')).data, owner_id: s.userId }));
    }
    if (err) throw new Error(err.message);
    await audit(id ? 'crm.customer_update' : 'crm.customer_create', 'customer', id, null, vals);
  } catch (e) {
    await errBack(back, e);
  }
  revalidatePath('/crm');
}

export async function followUpAction(formData: FormData) {
  const s = await requirePerm('crm.write');
  const sb = createClient();
  const customer = String(formData.get('customer_id') ?? '');
  const back = `/crm/${customer}`;
  try {
    const { error } = await sb.from('follow_ups').insert({
      company_id: (await sb.rpc('fn_company_id')).data,
      customer_id: customer,
      user_id: s.userId,
      content: String(formData.get('content') ?? '').trim(),
      method: String(formData.get('method') ?? 'call'),
      next_at: String(formData.get('next_at') ?? '') || null,
    });
    if (error) throw new Error(error.message);
    await audit('crm.follow_up', 'follow_up', customer, null, null);
  } catch (e) {
    await errBack(back, e);
  }
  revalidatePath(back);
}

export async function opportunitySaveAction(formData: FormData) {
  const s = await requirePerm('crm.write');
  const sb = createClient();
  const id = String(formData.get('id') ?? '') || null;
  const vals = {
    customer_id: String(formData.get('customer_id') ?? ''),
    title: String(formData.get('title') ?? '').trim(),
    amount: Number(formData.get('amount') ?? 0),
    stage: String(formData.get('stage') ?? 'prospecting'),
    expected_date: String(formData.get('expected_date') ?? '') || null,
    owner_id: s.userId,
  };
  const back = '/crm?tab=opps';
  if (!vals.customer_id || !vals.title) await errBack(back, new Error('客户与标题必填'));
  try {
    const { error } = id
      ? await sb.from('opportunities').update(vals).eq('id', id)
      : await sb.from('opportunities').insert({ ...vals, company_id: (await sb.rpc('fn_company_id')).data });
    if (error) throw new Error(error.message);
    await audit('crm.opportunity_save', 'opportunity', id, null, vals);
  } catch (e) {
    await errBack(back, e);
  }
  revalidatePath('/crm');
}

export async function contractSaveAction(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/login');
  if (!s.perms.includes('crm.write')) redirect('/crm?error=' + encodeURIComponent('缺少权限'));
  const sb = createClient();
  const id = String(formData.get('id') ?? '') || null;
  const vals = {
    customer_id: String(formData.get('customer_id') ?? ''),
    title: String(formData.get('title') ?? '').trim(),
    amount: Number(formData.get('amount') ?? 0),
    sign_date: String(formData.get('sign_date') ?? '') || null,
    status: String(formData.get('status') ?? 'active'),
    owner_id: s.userId,
  };
  const back = '/crm?tab=contracts';
  if (!vals.customer_id || !vals.title) await errBack(back, new Error('客户与标题必填'));
  try {
    const { error } = id
      ? await sb.from('contracts').update(vals).eq('id', id)
      : await sb.from('contracts').insert({ ...vals, company_id: (await sb.rpc('fn_company_id')).data });
    if (error) throw new Error(error.message);
    await audit('crm.contract_save', 'contract', id, null, vals);
  } catch (e) {
    await errBack(back, e);
  }
  revalidatePath('/crm');
}

export async function paymentMarkPaidAction(formData: FormData) {
  const s = await requirePerm('crm.write');
  const sb = createClient();
  const id = String(formData.get('id') ?? '');
  const back = '/crm?tab=contracts';
  try {
    const { error } = await sb.from('payment_plans').update({ status: 'paid', paid_at: new Date().toISOString() }).eq('id', id);
    if (error) throw new Error(error.message);
    await audit('crm.payment_paid', 'payment_plan', id, { status: 'pending' }, { status: 'paid' });
  } catch (e) {
    await errBack(back, e);
  }
  revalidatePath('/crm');
}
