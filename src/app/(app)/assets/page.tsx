import { createClient } from '@/lib/supabase/server';
import { requirePerm } from '@/lib/session';
import { PageHeader, Table, Empty, ErrorBanner, StatusBadge, Card, Field } from '@/components/ui';
import { assetBorrowAction, assetReturnAction, assetCreateAction } from '@/app/actions/adminops';

export default async function AssetsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  const s = await requirePerm('asset.read');
  const sb = createClient();
  const canAdmin = s.perms.includes('asset.admin');

  const [{ data: assets }, { data: records }] = await Promise.all([
    sb.from('assets').select('*, profiles(full_name)').order('code'),
    sb.from('asset_records').select('*, assets(name), profiles(full_name)').order('created_at', { ascending: false }).limit(15),
  ]);

  return (
    <div>
      <PageHeader title="资产" desc="领用 / 归还 / 台账" />
      <ErrorBanner msg={sp.error} />

      {canAdmin && (
        <details className="mb-3">
          <summary className="cursor-pointer text-sm text-blue-600 mb-2">+ 新增资产</summary>
          <Card>
            <form action={assetCreateAction} className="grid md:grid-cols-5 gap-2 items-end">
              <Field label="编号 *"><input name="code" required className="input" placeholder="ZC-007" /></Field>
              <Field label="名称 *"><input name="name" required className="input" /></Field>
              <Field label="类别">
                <select name="category" className="input"><option value="电脑">电脑</option><option value="家具">家具</option><option value="其他">其他</option></select>
              </Field>
              <div className="md:col-span-2"><button className="btn-primary">入库</button></div>
            </form>
          </Card>
        </details>
      )}

      {assets.length === 0 ? <Empty /> : (
        <Table head={['编号', '名称', '类别', '状态', '使用人', '操作']}>
          {assets.map((a: any) => (
            <tr key={a.id}>
              <td className="td text-xs">{a.code}</td>
              <td className="td">{a.name}</td>
              <td className="td">{a.category ?? '-'}</td>
              <td className="td"><StatusBadge status={a.status} /></td>
              <td className="td">{a.profiles?.full_name ?? '-'}</td>
              <td className="td">
                {a.status === 'idle' && (
                  <form action={assetBorrowAction}>
                    <input type="hidden" name="asset_id" value={a.id} />
                    <button className="text-xs text-blue-600 hover:underline">领用</button>
                  </form>
                )}
                {a.status === 'in_use' && (a as any).profiles?.full_name === s.profile?.full_name && (
                  <form action={assetReturnAction}>
                    <input type="hidden" name="asset_id" value={a.id} />
                    <button className="text-xs text-green-600 hover:underline">归还</button>
                  </form>
                )}
              </td>
            </tr>
          ))}
        </Table>
      )}

      <div className="mt-4">
        <div className="text-sm font-medium mb-2">最近动态</div>
        {records?.length ? (
          <Table head={['资产', '动作', '经手人', '时间', '备注']}>
            {records.map((r: any) => (
              <tr key={r.id}>
                <td className="td">{(r as any).assets?.name ?? '-'}</td>
                <td className="td">{r.action === 'borrow' ? '领用' : r.action === 'return' ? '归还' : r.action}</td>
                <td className="td">{(r as any).profiles?.full_name ?? '-'}</td>
                <td className="td text-xs">{String(r.created_at).slice(0, 16).replace('T', ' ')}</td>
                <td className="td text-xs text-slate-500">{r.note ?? ''}</td>
              </tr>
            ))}
          </Table>
        ) : <Empty text="暂无记录" />}
      </div>
    </div>
  );
}
