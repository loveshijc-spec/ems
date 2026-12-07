import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { requirePerm } from '@/lib/session';
import { Card, PageHeader, Table, Empty, ErrorBanner, StatusBadge, DDate, Field } from '@/components/ui';
import { customerSaveAction, followUpAction } from '@/app/actions/crm';

const METHODS: Record<string, string> = { call: '电话', visit: '拜访', email: '邮件', wechat: '微信', other: '其他' };

export default async function CustomerDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  await requirePerm('crm.read');
  const sb = createClient();

  const { data: c } = await sb.from('customers').select('*, profiles(full_name)').eq('id', id).maybeSingle();
  if (!c) notFound();

  const [contactsRes, followsRes, oppsRes, contractsRes] = await Promise.all([
    sb.from('contacts').select('*').eq('customer_id', id),
    sb.from('follow_ups').select('*, profiles(full_name)').eq('customer_id', id).order('created_at', { ascending: false }).limit(30),
    sb.from('opportunities').select('*').eq('customer_id', id),
    sb.from('contracts').select('*').eq('customer_id', id),
  ]);

  return (
    <div className="max-w-3xl">
      <PageHeader
        title={c.name}
        desc={`${c.industry ?? ''} ${c.source ? '· 来源：' + c.source : ''} · 负责人：${(c as any).profiles?.full_name ?? '-'}`}
        actions={<Link href="/crm" className="btn-ghost">返回</Link>}
      />
      <ErrorBanner msg={sp.error} />

      <div className="grid md:grid-cols-2 gap-4 mb-4">
        <Card>
          <div className="text-sm font-medium mb-2">联系人</div>
          {contactsRes.data?.length ? (
            <ul className="text-sm space-y-1.5">
              {contactsRes.data.map((ct: any) => (
                <li key={ct.id}>
                  <span className="font-medium">{ct.name}</span>
                  {ct.title ? <span className="text-slate-400 text-xs"> {ct.title}</span> : null}
                  <div className="text-xs text-slate-500">{ct.phone ?? ''} {ct.email ?? ''}</div>
                </li>
              ))}
            </ul>
          ) : <Empty text="暂无联系人" />}
        </Card>
        <Card>
          <div className="text-sm font-medium mb-2">商机 / 合同</div>
          <ul className="text-sm space-y-1">
            {oppsRes.data?.map((o: any) => <li key={o.id}>商机：{o.title} <StatusBadge status={o.stage} /></li>)}
            {contractsRes.data?.map((ct: any) => <li key={ct.id}>合同：{ct.title} <StatusBadge status={ct.status} /></li>)}
            {!oppsRes.data?.length && !contractsRes.data?.length && <Empty />}
          </ul>
        </Card>
      </div>

      <Card className="mb-4">
        <div className="text-sm font-medium mb-2">跟进记录</div>
        {followsRes.data?.length ? (
          <ul className="space-y-2 text-sm">
            {followsRes.data.map((f: any) => (
              <li key={f.id} className="flex gap-2 items-baseline">
                <span className="badge bg-slate-100 text-slate-600">{METHODS[f.method] ?? f.method}</span>
                <span className="flex-1">{f.content}</span>
                <span className="text-xs text-slate-400">{(f as any).profiles?.full_name} · <DDate v={f.created_at} /></span>
              </li>
            ))}
          </ul>
        ) : <Empty text="暂无跟进" />}
      </Card>

      <Card>
        <div className="text-sm font-medium mb-2">写跟进</div>
        <form action={followUpAction} className="space-y-2">
          <input type="hidden" name="customer_id" value={id} />
          <Field label="内容 *"><textarea name="content" required rows={2} className="input" /></Field>
          <div className="grid md:grid-cols-3 gap-2">
            <Field label="方式">
              <select name="method" className="input">
                {Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Field>
            <Field label="下次跟进"><input name="next_at" type="datetime-local" className="input" /></Field>
            <div className="flex items-end"><button className="btn-primary">保存</button></div>
          </div>
        </form>
      </Card>

      <details className="mt-4">
        <summary className="cursor-pointer text-sm text-slate-500">编辑客户信息</summary>
        <Card className="mt-2">
          <form action={customerSaveAction} className="grid md:grid-cols-3 gap-2 items-end">
            <input type="hidden" name="id" value={id} />
            <Field label="名称"><input name="name" defaultValue={c.name} className="input" /></Field>
            <Field label="行业"><input name="industry" defaultValue={c.industry ?? ''} className="input" /></Field>
            <Field label="来源"><input name="source" defaultValue={c.source ?? ''} className="input" /></Field>
            <Field label="状态">
              <select name="status" defaultValue={c.status} className="input">
                <option value="active">合作中</option><option value="inactive">停用</option>
              </select>
            </Field>
            <Field label="备注"><input name="remark" defaultValue={c.remark ?? ''} className="input" /></Field>
            <div><button className="btn-primary">保存</button></div>
          </form>
        </Card>
      </details>
    </div>
  );
}
