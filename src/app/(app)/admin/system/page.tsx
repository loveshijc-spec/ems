import { createClient } from '@/lib/supabase/server';
import { requirePerm } from '@/lib/session';
import { PageHeader, Card, Table, Empty, ErrorBanner, Field } from '@/components/ui';
import { paramSaveAction, dictItemSaveAction } from '@/app/actions/admin';

export default async function AdminSystem({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  await requirePerm('sys.admin');
  const sb = createClient();

  const [{ data: params }, { data: dicts }] = await Promise.all([
    sb.from('system_params').select('*').order('key'),
    sb.from('dict_items').select('*').order('dict_code').order('sort'),
  ]);

  const groups = new Map<string, any[]>();
  for (const d of dicts ?? []) {
    if (!groups.has(d.dict_code)) groups.set(d.dict_code, []);
    groups.get(d.dict_code)!.push(d);
  }

  return (
    <div>
      <PageHeader title="系统设置" desc="参数与数据字典" />
      <ErrorBanner msg={sp.error} />

      <div className="grid md:grid-cols-2 gap-4 mb-4">
        <Card>
          <div className="text-sm font-medium mb-2">系统参数</div>
          {params.length === 0 ? <Empty /> : (
            <Table head={['参数', '值', '备注']}>
              {params.map((p: any) => (
                <tr key={p.key}>
                  <td className="td text-xs"><code>{p.key}</code></td>
                  <td className="td text-xs">{p.value}</td>
                  <td className="td text-xs text-slate-400">{p.remark ?? ''}</td>
                </tr>
              ))}
            </Table>
          )}
          <form action={paramSaveAction} className="grid grid-cols-3 gap-2 mt-3 items-end">
            <Field label="参数名"><input name="key" required className="input" placeholder="work_start_time" /></Field>
            <Field label="值"><input name="value" required className="input" placeholder="09:00" /></Field>
            <div className="grid gap-1"><Field label="备注"><input name="remark" className="input" /></Field><button className="btn-ghost">保存</button></div>
          </form>
        </Card>
        <Card>
          <div className="text-sm font-medium mb-2">数据字典</div>
          {[...groups.entries()].map(([code, items]) => (
            <div key={code} className="text-xs mb-2">
              <code className="text-slate-400">{code}：</code>
              {items.map((i: any) => `${i.label}(${i.value})`).join('、')}
            </div>
          ))}
          {dicts.length === 0 && <Empty />}
          <form action={dictItemSaveAction} className="grid grid-cols-4 gap-2 mt-3 items-end">
            <Field label="字典代码"><input name="dict_code" required className="input" placeholder="expense_type" /></Field>
            <Field label="值"><input name="value" required className="input" placeholder="travel" /></Field>
            <Field label="标签"><input name="label" required className="input" placeholder="差旅" /></Field>
            <div className="grid gap-1"><Field label="排序"><input name="sort" type="number" defaultValue={99} className="input" /></Field><button className="btn-ghost">添加</button></div>
          </form>
        </Card>
      </div>
    </div>
  );
}
