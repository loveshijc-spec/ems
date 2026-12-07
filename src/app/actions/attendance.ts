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

export async function checkinAction(formData: FormData) {
  await requirePerm('att.self');
  const sb = createClient();
  const kind = String(formData.get('kind') ?? 'in');
  try {
    const { data, error } = await sb.rpc('fn_do_checkin', { p_kind: kind, p_ip: getClientIp() });
    if (error) throw new Error(error.message);
    await audit(`att.checkin_${kind}`, 'checkin', String((data as any)?.work_date ?? ''), null, data);
  } catch (e) {
    await errBack('/attendance', e);
  }
  revalidatePath('/attendance');
  revalidatePath('/dashboard');
}

/** 管理员补登/更正（att.admin）：写 attendance_overrides 并同步 checkins */
export async function overrideAction(formData: FormData) {
  await requirePerm('att.admin');
  const sb = createClient();
  const user = String(formData.get('user_id') ?? '');
  const date = String(formData.get('work_date') ?? '');
  const field = String(formData.get('field') ?? '');
  const value = String(formData.get('value') ?? '').trim();
  const reason = String(formData.get('reason') ?? '').trim() || null;
  const back = '/attendance/admin';
  if (!user || !date || !value) await errBack(back, new Error('请完整填写员工、日期与数值'));

  try {
    const ins = await sb.from('attendance_overrides').insert({
      company_id: (await sb.rpc('fn_company_id')).data,
      user_id: user,
      work_date: date,
      field,
      value,
      reason,
      source: 'admin',
    });
    if (ins.error) throw new Error(ins.error.message);

    if (field === 'check_in' || field === 'check_out') {
      const t = `${date}T${String(value).slice(0, 5)}:00+08:00`;
      const col = field;
      const statusCol = field === 'check_in' ? 'in_status' : 'out_status';
      const up = await sb
        .from('checkins')
        .upsert(
          { company_id: (await sb.rpc('fn_company_id')).data, user_id: user, work_date: date, [col]: t, [statusCol]: 'normal' },
          { onConflict: 'user_id,work_date' },
        );
      if (up.error) throw new Error(up.error.message);
    }
    await audit('att.override', 'attendance_override', `${user}:${date}:${field}`, null, { value, reason });
  } catch (e) {
    await errBack(back, e);
  }
  revalidatePath(back);
}
