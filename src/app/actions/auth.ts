'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getClientIp } from '@/lib/ip';
import { audit, getSession } from '@/lib/session';

export async function loginAction(formData: FormData) {
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const password = String(formData.get('password') ?? '');
  const next = String(formData.get('next') ?? '/dashboard');
  if (!email || !password) redirect('/login?error=' + encodeURIComponent('请输入邮箱和密码'));

  const sb = createClient();
  const ip = getClientIp();

  // 登录失败锁定（5 次/15 分钟）——服务端裁决
  const { data: blocked } = await sb.rpc('fn_login_blocked_minutes', { p_email: email });
  if (blocked && Number(blocked) > 0) {
    redirect('/login?error=' + encodeURIComponent(`失败次数过多，请 ${blocked} 分钟后再试`));
  }

  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) {
    await sb.rpc('fn_record_login', { p_email: email, p_ip: ip, p_ok: false });
    redirect('/login?error=' + encodeURIComponent('邮箱或密码错误'));
  }
  await sb.rpc('fn_record_login', { p_email: email, p_ip: ip, p_ok: true });

  // 停用账号立即拒绝
  const s = await getSession();
  if (s?.profile && !s.profile.is_active) {
    await sb.auth.signOut();
    redirect('/login?error=' + encodeURIComponent('账号已停用，请联系管理员'));
  }
  await audit('auth.login', 'auth', email, null, { ip });
  redirect(next.startsWith('/') ? next : '/dashboard');
}

export async function logoutAction() {
  const sb = createClient();
  const s = await getSession();
  if (s) await audit('auth.logout', 'auth', s.email, null, null);
  await sb.auth.signOut();
  redirect('/login');
}
