import { createClient } from './supabase/server';
import { getClientIp, getUserAgent } from './ip';

export type Session = {
  userId: string;
  email: string;
  profile: {
    id: string;
    full_name: string;
    dept_id: string | null;
    dept_name?: string | null;
    is_active: boolean;
    hired_at: string | null;
  } | null;
  perms: string[];
  scopes: { role_code: string; scope: string }[];
};

/** 当前登录用户 + 权限点（缓存于单次请求内） */
export async function getSession(): Promise<Session | null> {
  const sb = createClient();
  const { data: userData } = await sb.auth.getUser();
  if (!userData?.user) return null;
  const uid = userData.user.id;
  const email = userData.user.email ?? '';
  const { data: profile } = await sb
    .from('profiles')
    .select('id, full_name, dept_id, is_active, hired_at, org_units(name)')
    .eq('id', uid)
    .maybeSingle();
  const { data: permsData } = await sb.rpc('fn_my_perms', { p_user: uid });
  const { data: rolesData } = await sb
    .from('user_roles')
    .select('role_code, scope')
    .eq('user_id', uid);
  return {
    userId: uid,
    email,
    profile: profile
      ? {
          id: profile.id,
          full_name: profile.full_name,
          dept_id: profile.dept_id,
          dept_name: (profile as any).org_units?.name ?? null,
          is_active: profile.is_active,
          hired_at: profile.hired_at,
        }
      : null,
    perms: permsData ?? [],
    scopes: rolesData ?? [],
  };
}

export function can(s: Session | null, perm: string): boolean {
  return !!s && s.perms.includes(perm);
}

export function scopeOf(s: Session | null, perm: string): 'all' | 'dept' | 'self' | null {
  if (!s) return null;
  const rs = s.scopes.filter((r) => PERM_ROLES[perm]?.includes(r.role_code));
  if (rs.length === 0) return s.perms.includes(perm) ? 'all' : null;
  if (rs.some((r) => r.scope === 'all')) return 'all';
  if (rs.some((r) => r.scope === 'dept')) return 'dept';
  return 'self';
}

/** UI 菜单/按钮展示用近似映射；真正的裁决在数据库 RLS/RPC */
const PERM_ROLES: Record<string, string[]> = {};

export async function requireSession(): Promise<Session> {
  const s = await getSession();
  if (!s) throw new Error('未登录');
  if (s.profile && !s.profile.is_active) throw new Error('账号已停用');
  return s;
}

export async function requirePerm(perm: string): Promise<Session> {
  const s = await requireSession();
  if (!s.perms.includes(perm)) throw new Error(`缺少权限：${perm}`);
  return s;
}

/** 审计（IP 由服务端注入，不信任客户端） */
export async function audit(
  action: string,
  objectType: string,
  objectId: string | null,
  before: unknown,
  after: unknown,
) {
  const sb = createClient();
  const s = await getSession();
  if (!s) return;
  await sb.rpc('fn_audit_write', {
    p_action: action,
    p_object_type: objectType,
    p_object_id: objectId,
    p_before: before ?? null,
    p_after: after ?? null,
    p_ip: getClientIp(),
    p_ua: getUserAgent(),
  });
}
