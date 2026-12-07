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

export async function payrollGenerateAction(formData: FormData) {
  await requirePerm('pay.admin');
  const sb = createClient();
  const month = String(formData.get('month') ?? '');
  try {
    const { data, error } = await sb.rpc('fn_payroll_generate', { p_month: month, p_ip: getClientIp() });
    if (error) throw new Error(error.message);
    await audit('payroll.generate', 'payroll_period', month, null, { count: data });
  } catch (e) {
    await errBack('/payroll/admin', e);
  }
  revalidatePath('/payroll/admin');
  redirect(`/payroll/admin?ok=${encodeURIComponent(`已生成/更新 ${month} 薪资`)}`);
}

export async function payrollSealAction(formData: FormData) {
  await requirePerm('pay.admin');
  const sb = createClient();
  const month = String(formData.get('month') ?? '');
  try {
    const { error } = await sb.rpc('fn_payroll_seal', { p_month: month, p_ip: getClientIp() });
    if (error) throw new Error(error.message);
    await audit('payroll.seal', 'payroll_period', month, { status: 'draft' }, { status: 'sealed' });
  } catch (e) {
    await errBack('/payroll/admin', e);
  }
  revalidatePath('/payroll/admin');
  redirect(`/payroll/admin?ok=${encodeURIComponent(`${month} 已封存`)}`);
}

/** 更新员工薪资项（pay.admin） */
export async function salaryUpsertAction(formData: FormData) {
  await requirePerm('pay.admin');
  const sb = createClient();
  const user = String(formData.get('user_id') ?? '');
  const code = String(formData.get('item_code') ?? '');
  const amount = Number(formData.get('amount') ?? 0);
  const back = '/payroll/admin';
  try {
    const cid = (await sb.rpc('fn_company_id')).data;
    const { error } = await sb.from('employee_salaries').upsert(
      { company_id: cid, user_id: user, item_code: code, amount, effective_from: new Date().toISOString().slice(0, 10) },
      { onConflict: 'company_id,user_id,item_code,effective_from' },
    );
    if (error) throw new Error(error.message);
    await audit('payroll.salary_upsert', 'employee_salary', `${user}:${code}`, null, { amount });
  } catch (e) {
    await errBack(back, e);
  }
  revalidatePath(back);
}
