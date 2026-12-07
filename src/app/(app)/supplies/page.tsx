import { createClient } from '@/lib/supabase/server';
import { requirePerm } from '@/lib/session';
import { PageHeader, Table, Empty, ErrorBanner, Card, Field } from '@/components/ui';
import { supplyTakeAction, supplyRestockAction, supplyCreateAction } from '@/app/actions/adminops';

export default async function SuppliesPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  const s = await requirePerm('supply.read');
  const sb = createClient();
  const canAdmin = s.perms.includes('supply.admin');

  const [{ data: supplies }, { data: records }] = await Promise.all([
    sb.from('supplies').select('*').order('name'),
    sb.from('supply_records').select('*, supplies(name), profiles(full_name)').order('created_at', { ascending: false }).limit(15),
  ]);

  return (
    <div>
      <PageHeader title="办公用品" desc="库存 / 领用 / 补货（低库存标红）" />
      <ErrorBanner msg={sp.error} />

      {canAdmin && (
        <details className="mb-3">
          <summary className="cursor-pointer text-sm text-blue-600 mb-2">+ 新增用品 / 补货</summary>
          <div className="grid md:grid-cols-2 gap-3 mt-2">
            <Card>
              <form action={supplyCreateAction} className="space-y-2">
                <Field label="名称 *"><input name="name" required className="input" /></Field>
                <Field label="单位"><input name="unit" defaultValue="件" className="input" /></Field>
                <Field label="初始库存"><input name="stock" type="number" defaultValue={0} className="input" /></Field>
                <Field label="预警值"><input name="alert_stock" type="number" defaultValue={5} className="input" /></Field>
                <button className="btn-primary">新增</button>
              </form>
            </Card>
            <Card>
              <form action={supplyRestockAction} className="space-y-2">
                <Field label="用品">
                  <select name="supply_id" required className="input">
                    {(supplies ?? []).map((sp2: any) => <option key={sp2.id} value={sp2.id}>{sp2.name}（余 {sp2.stock}）</option>)}
                  </select>
                </Field>
                <Field label="入库数量"><input name="qty" type="number" required className="input" /></Field>
                <button className="btn-primary">补货</button>
              </form>
            </Card>
          </div>
        </details>
      )}

      {supplies.length === 0 ? <Empty /> : (
        <Table head={['名称', '库存', '预警值', '单位', '操作']}>
          {supplies.map((sp2: any) => (
            <tr key={sp2.id}>
              <td className="td">
                {sp2.name}
                {sp2.stock <= sp2.alert_stock && <span className="badge bg-red-100 text-red-600 ml-2">低库存</span>}
              </td>
              <td className="td font-bold">{sp2.stock}</td>
              <td className="td">{sp2.alert_stock}</td>
              <td className="td">{sp2.unit}</td>
              <td className="td">
                <form action={supplyTakeAction} className="flex gap-1 items-center">
                  <input type="hidden" name="supply_id" value={sp2.id} />
                  <input name="qty" type="number" defaultValue={1} className="input !w-16 !py-1" />
                  <button className="text-xs text-blue-600 hover:underline" disabled={sp2.stock <= 0}>领用</button>
                </form>
              </td>
            </tr>
          ))}
        </Table>
      )}

      <div className="mt-4">
        <div className="text-sm font-medium mb-2">最近领用/入库</div>
        {records?.length ? (
          <Table head={['用品', '动作', '数量', '经手人', '时间']}>
            {records.map((r: any) => (
              <tr key={r.id}>
                <td className="td">{(r as any).supplies?.name ?? '-'}</td>
                <td className="td">{r.action === 'out' ? '领用' : '入库'}</td>
                <td className="td">{r.qty}</td>
                <td className="td">{(r as any).profiles?.full_name ?? '-'}</td>
                <td className="td text-xs">{String(r.created_at).slice(0, 16).replace('T', ' ')}</td>
              </tr>
            ))}
          </Table>
        ) : <Empty text="暂无记录" />}
      </div>
    </div>
  );
}
