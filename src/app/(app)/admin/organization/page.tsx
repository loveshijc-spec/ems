import { createClient } from '@/lib/supabase/server';
import { requirePerm } from '@/lib/session';
import { PageHeader, Card, Table, Empty, ErrorBanner, OkBanner, Field } from '@/components/ui';
import { orgSaveAction, positionSaveAction } from '@/app/actions/admin';

export default async function AdminOrganization({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const sp = await searchParams;
  await requirePerm('org.write');
  const sb = createClient();

  const [{ data: orgs }, { data: positions }, { data: people }] = await Promise.all([
    sb.from('org_units').select('*, profiles(full_name)').order('sort'),
    sb.from('positions').select('*').order('level'),
    sb.from('profiles').select('id, full_name').eq('is_active', true),
  ]);

  return (
    <div>
      <PageHeader title="组织管理" desc="部门与岗位维护" />
      <ErrorBanner msg={sp.error} />
      <OkBanner msg={sp.ok} />

      <div className="grid md:grid-cols-2 gap-4 mb-4">
        <Card>
          <div className="text-sm font-medium mb-2">新增部门</div>
          <form action={orgSaveAction} className="space-y-2">
            <Field label="部门名称 *"><input name="name" required className="input" /></Field>
            <Field label="上级部门">
              <select name="parent_id" className="input">
                <option value="">无（一级部门）</option>
                {(orgs ?? []).map((o: any) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </Field>
            <Field label="负责人">
              <select name="leader_id" className="input">
                <option value="">暂无</option>
                {(people ?? []).map((p: any) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
              </select>
            </Field>
            <Field label="排序"><input name="sort" type="number" defaultValue={99} className="input" /></Field>
            <button className="btn-primary">创建</button>
          </form>
        </Card>
        <Card>
          <div className="text-sm font-medium mb-2">新增岗位</div>
          <form action={positionSaveAction} className="space-y-2">
            <Field label="岗位名称 *"><input name="name" required className="input" /></Field>
            <Field label="职级"><input name="level" type="number" defaultValue={5} className="input" /></Field>
            <button className="btn-primary">创建</button>
          </form>
          <div className="mt-3 text-xs text-slate-400">已有岗位：{(positions ?? []).map((p: any) => `${p.name}(L${p.level})`).join('、') || '无'}</div>
        </Card>
      </div>

      {orgs.length === 0 ? <Empty /> : (
        <Table head={['部门', '上级', '负责人', '排序', '编辑']}>
          {orgs.map((o: any) => (
            <tr key={o.id}>
              <td className="td font-medium">{o.name}</td>
              <td className="td">{(orgs ?? []).find((x: any) => x.id === o.parent_id)?.name ?? '-'}</td>
              <td className="td">{o.profiles?.full_name ?? '-'}</td>
              <td className="td">{o.sort}</td>
              <td className="td">
                <details>
                  <summary className="text-xs text-blue-600 cursor-pointer">修改</summary>
                  <form action={orgSaveAction} className="grid grid-cols-2 gap-2 mt-2 items-end">
                    <input type="hidden" name="id" value={o.id} />
                    <Field label="名称"><input name="name" defaultValue={o.name} className="input" /></Field>
                    <Field label="负责人">
                      <select name="leader_id" defaultValue={o.leader_id ?? ''} className="input">
                        <option value="">暂无</option>
                        {(people ?? []).map((p: any) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
                      </select>
                    </Field>
                    <Field label="上级">
                      <select name="parent_id" defaultValue={o.parent_id ?? ''} className="input">
                        <option value="">无</option>
                        {(orgs ?? []).filter((x: any) => x.id !== o.id).map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}
                      </select>
                    </Field>
                    <div><button className="btn-ghost">保存</button></div>
                  </form>
                </details>
              </td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
