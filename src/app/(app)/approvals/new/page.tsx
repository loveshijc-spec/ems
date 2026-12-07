import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { requirePerm } from '@/lib/session';
import { Card, PageHeader, ErrorBanner, Field } from '@/components/ui';
import { submitApprovalAction } from '@/app/actions/approvals';
import type { FormSchema } from '@/core/form';

export default async function NewApprovalPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; error?: string }>;
}) {
  const sp = await searchParams;
  await requirePerm('appr.submit');
  const sb = createClient();
  const { data: types } = await sb
    .from('approval_types')
    .select('code, name, icon, form_schema')
    .eq('active', true)
    .order('sort');

  const cur = (types ?? []).find((t: any) => t.code === sp.type);

  if (!cur) {
    return (
      <div>
        <PageHeader title="发起审批" desc="选择审批类型" />
        <ErrorBanner msg={sp.error} />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {(types ?? []).map((t: any) => (
            <Link key={t.code} href={`/approvals/new?type=${t.code}`}>
              <Card className="hover:border-blue-400 transition">
                <div className="text-2xl mb-1">{t.icon}</div>
                <div className="text-sm font-medium">{t.name}</div>
              </Card>
            </Link>
          ))}
        </div>
        {(types ?? []).length === 0 && <Card>未配置审批类型，请联系管理员。</Card>}
      </div>
    );
  }

  const schema = (cur.form_schema ?? []) as FormSchema;
  return (
    <div className="max-w-xl">
      <PageHeader
        title={`${cur.icon} ${cur.name}`}
        desc="带 * 为必填；提交后按模板流转"
        actions={<Link href="/approvals/new" className="btn-ghost">重选类型</Link>}
      />
      <ErrorBanner msg={sp.error} />
      <Card>
        <form action={submitApprovalAction} className="space-y-3">
          <input type="hidden" name="type" value={cur.code} />
          <Field label="标题 *">
            <input name="title" required className="input" placeholder={`${cur.name}：${'{姓名} {摘要}'}`} />
          </Field>
          {schema.map((f) => (
            <Field key={f.key} label={`${f.label}${f.required ? ' *' : ''}`}>
              {f.type === 'select' ? (
                <select name={`f__${f.key}`} required={f.required} className="input" defaultValue="">
                  <option value="" disabled>请选择</option>
                  {(f.options ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              ) : f.type === 'textarea' ? (
                <textarea name={`f__${f.key}`} required={f.required} rows={3} className="input" />
              ) : (
                <input
                  name={`f__${f.key}`}
                  required={f.required}
                  className="input"
                  type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : f.type === 'datetime' ? 'datetime-local' : 'text'}
                  step={f.type === 'number' ? '0.01' : undefined}
                />
              )}
            </Field>
          ))}
          <Field label="抄送（可选，多个邮箱用逗号分隔）">
            <input name="cc" className="input" placeholder="emp-fin@demo.ems, hr@demo.ems" />
          </Field>
          <Field label="附件（可选）">
            <input name="files" type="file" multiple className="input" />
          </Field>
          <div className="pt-2">
            <button className="btn-primary">提交审批</button>
          </div>
        </form>
      </Card>
    </div>
  );
}
