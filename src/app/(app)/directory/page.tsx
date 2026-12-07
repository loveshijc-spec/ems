import { createClient } from '@/lib/supabase/server';
import { requirePerm } from '@/lib/session';
import { PageHeader, Table, Empty, DDate } from '@/components/ui';

export default async function Directory() {
  await requirePerm('emp.read');
  const sb = createClient();
  const { data: emps } = await sb
    .from('profiles')
    .select('id, full_name, email, phone, hired_at, org_units(name), positions(name)')
    .eq('is_active', true)
    .order('org_units(sort)');

  return (
    <div>
      <PageHeader title="通讯录" desc="在职员工（敏感字段按权限隐藏）" />
      {emps.length === 0 ? <Empty /> : (
        <Table head={['姓名', '部门', '岗位', '邮箱', '手机', '入职日']}>
          {emps.map((e: any) => (
            <tr key={e.id}>
              <td className="td">{e.full_name}</td>
              <td className="td">{e.org_units?.name ?? '-'}</td>
              <td className="td">{e.positions?.name ?? '-'}</td>
              <td className="td text-xs">{e.email}</td>
              <td className="td text-xs tabular-nums">{e.phone ?? '-'}</td>
              <td className="td text-xs"><DDate v={e.hired_at} /></td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
