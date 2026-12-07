import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { requirePerm } from '@/lib/session';
import { Card, PageHeader, Table, Empty, ErrorBanner, StatusBadge, Money, DDate, Tabs, Field } from '@/components/ui';
import { customerSaveAction, opportunitySaveAction, contractSaveAction, paymentMarkPaidAction } from '@/app/actions/crm';

const STAGES = ['prospecting', 'qualified', 'proposal', 'negotiation', 'won', 'lost'];
const STAGE_CN: Record<string, string> = { prospecting: '初步接触', qualified: '需求确认', proposal: '方案报价', negotiation: '商务谈判', won: '已成交', lost: '已失败' };

export default async function CrmPage({ searchParams }: { searchParams: Promise<{ tab?: string; error?: string }> }) {
  const sp = await searchParams;
  const tab = sp.tab ?? 'customers';
  const s = await requirePerm('crm.read');
  const sb = createClient();
  const canWrite = s.perms.includes('crm.write');

  const [{ data: customers }, { data: opps }, { data: contracts }, { data: payments }] = await Promise.all([
    sb.from('customers').select('*, profiles(full_name)').order('created_at', { ascending: false }),
    sb.from('opportunities').select('*, customers(name), profiles(full_name)').order('created_at', { ascending: false }),
    sb.from('contracts').select('*, customers(name), profiles(full_name)').order('sign_date', { ascending: false }),
    sb.from('payment_plans').select('*, contracts(title), customers(name)').order('due_date'),
  ]);

  return (
    <div>
      <PageHeader title="客户与销售" desc="客户 / 商机 / 合同与回款" />
      <ErrorBanner msg={sp.error} />
      <Tabs
        base="/crm"
        current={tab}
        tabs={[
          { key: 'customers', label: '客户' },
          { key: 'opps', label: '商机' },
          { key: 'contracts', label: '合同与回款' },
        ]}
      />

      {tab === 'customers' && (
        <>
          {canWrite && (
            <details className="mb-3">
              <summary className="cursor-pointer text-sm text-blue-600 mb-2">+ 新建客户</summary>
              <Card>
                <form action={customerSaveAction} className="grid md:grid-cols-6 gap-2 items-end">
                  <Field label="名称 *"><input name="name" required className="input" /></Field>
                  <Field label="行业"><input name="industry" className="input" /></Field>
                  <Field label="来源"><input name="source" className="input" /></Field>
                  <Field label="状态">
                    <select name="status" className="input"><option value="active">合作中</option><option value="inactive">停用</option></select>
                  </Field>
                  <Field label="备注"><input name="remark" className="input" /></Field>
                  <div><button className="btn-primary">保存</button></div>
                </form>
              </Card>
            </details>
          )}
          {customers.length === 0 ? <Empty /> : (
            <Table head={['名称', '行业', '来源', '状态', '负责人', '备注', '']}>
              {customers.map((c: any) => (
                <tr key={c.id}>
                  <td className="td"><Link href={`/crm/${c.id}`} className="text-blue-600 hover:underline">{c.name}</Link></td>
                  <td className="td">{c.industry ?? '-'}</td>
                  <td className="td">{c.source ?? '-'}</td>
                  <td className="td"><StatusBadge status={c.status} /></td>
                  <td className="td">{c.profiles?.full_name ?? '-'}</td>
                  <td className="td text-xs text-slate-500">{c.remark ?? ''}</td>
                  <td className="td"><Link href={`/crm/${c.id}`} className="text-xs text-slate-400">详情</Link></td>
                </tr>
              ))}
            </Table>
          )}
        </>
      )}

      {tab === 'opps' && (
        <>
          {canWrite && (
            <details className="mb-3">
              <summary className="cursor-pointer text-sm text-blue-600 mb-2">+ 新建商机</summary>
              <Card>
                <form action={opportunitySaveAction} className="grid md:grid-cols-6 gap-2 items-end">
                  <Field label="客户 *">
                    <select name="customer_id" required className="input">
                      {(customers ?? []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </Field>
                  <Field label="标题 *"><input name="title" required className="input" /></Field>
                  <Field label="金额"><input name="amount" type="number" className="input" /></Field>
                  <Field label="阶段">
                    <select name="stage" className="input">
                      {STAGES.map((st) => <option key={st} value={st}>{STAGE_CN[st]}</option>)}
                    </select>
                  </Field>
                  <Field label="预计成交"><input name="expected_date" type="date" className="input" /></Field>
                  <div><button className="btn-primary">保存</button></div>
                </form>
              </Card>
            </details>
          )}
          {opps.length === 0 ? <Empty /> : (
            <Table head={['标题', '客户', '金额', '阶段', '预计成交', '负责人']}>
              {opps.map((o: any) => (
                <tr key={o.id}>
                  <td className="td">{o.title}</td>
                  <td className="td">{o.customers?.name ?? '-'}</td>
                  <td className="td"><Money v={o.amount} /></td>
                  <td className="td"><StatusBadge status={o.stage} /> {STAGE_CN[o.stage] ?? ''}</td>
                  <td className="td"><DDate v={o.expected_date} /></td>
                  <td className="td">{o.profiles?.full_name ?? '-'}</td>
                </tr>
              ))}
            </Table>
          )}
        </>
      )}

      {tab === 'contracts' && (
        <>
          {canWrite && (
            <details className="mb-3">
              <summary className="cursor-pointer text-sm text-blue-600 mb-2">+ 新建合同</summary>
              <Card>
                <form action={contractSaveAction} className="grid md:grid-cols-6 gap-2 items-end">
                  <Field label="客户 *">
                    <select name="customer_id" required className="input">
                      {(customers ?? []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </Field>
                  <Field label="标题 *"><input name="title" required className="input" /></Field>
                  <Field label="金额"><input name="amount" type="number" className="input" /></Field>
                  <Field label="签订日"><input name="sign_date" type="date" className="input" /></Field>
                  <Field label="状态">
                    <select name="status" className="input"><option value="active">履行中</option><option value="closed">已完结</option></select>
                  </Field>
                  <div><button className="btn-primary">保存</button></div>
                </form>
              </Card>
            </details>
          )}
          {contracts.length === 0 ? <Empty /> : (
            <div className="mb-4">
              <Table head={['标题', '客户', '金额', '签订日', '状态', '负责人']}>
                {contracts.map((c: any) => (
                  <tr key={c.id}>
                    <td className="td">{c.title}</td>
                    <td className="td">{c.customers?.name ?? '-'}</td>
                    <td className="td"><Money v={c.amount} /></td>
                    <td className="td"><DDate v={c.sign_date} /></td>
                    <td className="td"><StatusBadge status={c.status} /></td>
                    <td className="td">{c.profiles?.full_name ?? '-'}</td>
                  </tr>
                ))}
              </Table>
            </div>
          )}
          <div className="text-sm font-medium mb-2 mt-4">回款计划</div>
          {payments.length === 0 ? <Empty /> : (
            <Table head={['合同', '客户', '到期日', '金额', '状态', '到账时间', '']}>
              {payments.map((p: any) => (
                <tr key={p.id}>
                  <td className="td">{p.contracts?.title ?? '-'}</td>
                  <td className="td">{p.customers?.name ?? '-'}</td>
                  <td className="td"><DDate v={p.due_date} /></td>
                  <td className="td"><Money v={p.amount} /></td>
                  <td className="td"><StatusBadge status={p.status} /></td>
                  <td className="td"><DDate v={p.paid_at} /></td>
                  <td className="td">
                    {canWrite && p.status === 'pending' && (
                      <form action={paymentMarkPaidAction}>
                        <input type="hidden" name="id" value={p.id} />
                        <button className="text-xs text-green-600 hover:underline">标记已到账</button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </>
      )}
    </div>
  );
}
