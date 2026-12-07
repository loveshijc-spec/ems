import { createClient } from '@/lib/supabase/server';
import { requirePerm } from '@/lib/session';
import { PERMS } from '@/core/perms';
import { PageHeader, Card, Table, Empty, ErrorBanner, Field } from '@/components/ui';
import { rolePermSaveAction, roleCreateAction } from '@/app/actions/admin';

export default async function AdminRoles({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  await requirePerm('role.write');
  const sb = createClient();

  const [{ data: roles }, { data: rolePerms }] = await Promise.all([
    sb.from('roles').select('*').order('code'),
    sb.from('role_permissions').select('role_code, perm_code'),
  ]);

  const permsOf = (code: string) => new Set((rolePerms ?? []).filter((p: any) => p.role_code === code).map((p: any) => p.perm_code));

  return (
    <div>
      <PageHeader title="角色权限" desc="角色 × 权限点矩阵（super_admin 不可改）" />
      <ErrorBanner msg={sp.error} />

      <details className="mb-3">
        <summary className="cursor-pointer text-sm text-blue-600 mb-2">+ 新建角色</summary>
        <Card>
          <form action={roleCreateAction} className="grid md:grid-cols-4 gap-2 items-end">
            <Field label="代码 *"><input name="code" required className="input" placeholder="finance" /></Field>
            <Field label="名称 *"><input name="name" required className="input" /></Field>
            <Field label="备注"><input name="remark" className="input" /></Field>
            <div><button className="btn-primary">创建（再在下方勾权限）</button></div>
          </form>
        </Card>
      </details>

      {roles.length === 0 ? <Empty /> : (
        <div className="space-y-3">
          {roles.map((r: any) => {
            const locked = r.code === 'super_admin';
            const cur = permsOf(r.code);
            return (
              <Card key={r.code}>
                <div className="flex items-baseline gap-2 mb-2">
                  <span className="font-medium text-sm">{r.name}</span>
                  <code className="text-xs text-slate-400">{r.code}</code>
                  {locked && <span className="badge bg-slate-100 text-slate-500">系统锁定</span>}
                  <span className="ml-auto text-xs text-slate-400">{cur.size} 项权限</span>
                </div>
                {!locked && (
                  <form action={rolePermSaveAction}>
                    <input type="hidden" name="role_code" value={r.code} />
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-1 text-xs">
                      {PERMS.map((p) => (
                        <label key={p.code} className="flex items-center gap-1.5">
                          <input type="checkbox" name="perms" value={p.code} defaultChecked={cur.has(p.code)} />
                          <span className="text-slate-600">{p.label}</span>
                          <code className="text-slate-300">{p.code}</code>
                        </label>
                      ))}
                    </div>
                    <button className="btn-ghost mt-2">保存 {r.name} 权限</button>
                  </form>
                )}
                {locked && (
                  <div className="text-xs text-slate-400">包含全部权限（含 sys.admin），仅用于系统初始化与应急。</div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
