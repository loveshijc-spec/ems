import { createClient } from '@/lib/supabase/server';
import { requirePerm } from '@/lib/session';
import { PageHeader, Card, Table, Empty, ErrorBanner, OkBanner, Field, StatusBadge } from '@/components/ui';
import { employeeCreateAction, employeeToggleAction, employeeRoleAction, employeeMoveAction } from '@/app/actions/admin';

const ROLE_OPTS = [
  { code: 'employee', label: '普通员工' },
  { code: 'dept_manager', label: '部门负责人' },
  { code: 'company_admin', label: '公司管理员' },
  { code: 'hr', label: 'HR' },
];

export default async function AdminEmployees({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const sp = await searchParams;
  await requirePerm('emp.write');
  const sb = createClient();

  const [{ data: emps }, { data: orgs }, { data: positions }, { data: userRoles }] = await Promise.all([
    sb.from('profiles').select('*, org_units(name), positions(name)').order('created_at'),
    sb.from('org_units').select('id, name').order('sort'),
    sb.from('positions').select('id, name').order('level'),
    sb.from('user_roles').select('user_id, role_code'),
  ]);

  const rolesOf = (uid: string) => (userRoles ?? []).filter((r: any) => r.user_id === uid).map((r: any) => r.role_code);

  return (
    <div>
      <PageHeader title="员工管理" desc="开通账号 / 分配角色 / 调整部门 / 停用" />
      <ErrorBanner msg={sp.error} />
      <OkBanner msg={sp.ok} />

      <details className="mb-3">
        <summary className="cursor-pointer text-sm text-blue-600 mb-2">+ 开通新员工账号</summary>
        <Card>
          <form action={employeeCreateAction} className="grid md:grid-cols-3 gap-2">
            <Field label="邮箱 *"><input name="email" type="email" required className="input" placeholder="zhang@demo.ems" /></Field>
            <Field label="姓名 *"><input name="full_name" required className="input" /></Field>
            <Field label="初始密码 *（≥8位）"><input name="password" required minLength={8} className="input" /></Field>
            <Field label="手机"><input name="phone" className="input" /></Field>
            <Field label="部门">
              <select name="dept_id" className="input">
                <option value="">未分配</option>
                {(orgs ?? []).map((o: any) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </Field>
            <Field label="岗位">
              <select name="position_id" className="input">
                <option value="">未分配</option>
                {(positions ?? []).map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>
            <Field label="直属上级">
              <select name="manager_id" className="input">
                <option value="">无</option>
                {(emps ?? []).filter((e: any) => e.is_active).map((e: any) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
              </select>
            </Field>
            <Field label="入职日期"><input name="hired_at" type="date" className="input" /></Field>
            <Field label="角色（可多选）">
              <div className="flex flex-wrap gap-2 text-xs">
                {ROLE_OPTS.map((r) => (
                  <label key={r.code} className="flex items-center gap-1">
                    <input type="checkbox" name="roles" value={r.code} defaultChecked={r.code === 'employee'} /> {r.label}
                  </label>
                ))}
              </div>
            </Field>
            <div className="md:col-span-3"><button className="btn-primary">开通账号</button></div>
          </form>
        </Card>
      </details>

      {emps.length === 0 ? <Empty /> : (
        <Table head={['姓名', '邮箱', '部门/岗位', '角色', '状态', '管理']}>
          {emps.map((e: any) => (
            <tr key={e.id}>
              <td className="td">{e.full_name}</td>
              <td className="td text-xs">{e.email}</td>
              <td className="td text-xs">{e.org_units?.name ?? '-'} / {e.positions?.name ?? '-'}</td>
              <td className="td text-xs">{rolesOf(e.id).join('、') || '-'}</td>
              <td className="td"><StatusBadge status={e.is_active ? 'active' : 'inactive'} /></td>
              <td className="td">
                <div className="flex flex-col gap-1">
                  <details>
                    <summary className="text-xs text-blue-600 cursor-pointer">调岗</summary>
                    <form action={employeeMoveAction} className="grid grid-cols-3 gap-1 mt-1 items-end">
                      <input type="hidden" name="id" value={e.id} />
                      <select name="dept_id" defaultValue={e.dept_id ?? ''} className="input !py-1 text-xs">
                        <option value="">部门</option>
                        {(orgs ?? []).map((o: any) => <option key={o.id} value={o.id}>{o.name}</option>)}
                      </select>
                      <select name="position_id" defaultValue={e.position_id ?? ''} className="input !py-1 text-xs">
                        <option value="">岗位</option>
                        {(positions ?? []).map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                      <button className="btn-ghost !py-1 text-xs">保存</button>
                    </form>
                  </details>
                  <details>
                    <summary className="text-xs text-blue-600 cursor-pointer">角色</summary>
                    <form action={employeeRoleAction} className="mt-1">
                      <input type="hidden" name="user_id" value={e.id} />
                      <div className="flex flex-wrap gap-2 text-xs mb-1">
                        {ROLE_OPTS.map((r) => (
                          <label key={r.code} className="flex items-center gap-1">
                            <input type="checkbox" name="roles" value={r.code} defaultChecked={rolesOf(e.id).includes(r.code)} /> {r.label}
                          </label>
                        ))}
                      </div>
                      <button className="btn-ghost !py-1 text-xs">保存角色</button>
                    </form>
                  </details>
                  <form action={employeeToggleAction}>
                    <input type="hidden" name="id" value={e.id} />
                    <input type="hidden" name="is_active" value={String(!e.is_active)} />
                    <button className={`text-xs hover:underline ${e.is_active ? 'text-red-500' : 'text-green-600'}`}>
                      {e.is_active ? '停用' : '启用'}
                    </button>
                  </form>
                </div>
              </td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
