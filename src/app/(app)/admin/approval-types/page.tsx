import { createClient } from '@/lib/supabase/server';
import { requirePerm } from '@/lib/session';
import { PageHeader, Card, ErrorBanner, StatusBadge } from '@/components/ui';
import { approvalTypeToggleAction } from '@/app/actions/admin';

export default async function AdminApprovalTypes({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  await requirePerm('sys.admin');
  const sb = createClient();
  const { data: types } = await sb.from('approval_types').select('*').order('code');

  return (
    <div>
      <PageHeader title="审批配置" desc="启用/停用审批类型，查看表单与流转模板（JSON）" />
      <ErrorBanner msg={sp.error} />
      <div className="space-y-3">
        {(types ?? []).map((t: any) => (
          <Card key={t.code}>
            <div className="flex items-baseline gap-2 mb-1">
              <span className="font-medium text-sm">{t.icon} {t.name}</span>
              <code className="text-xs text-slate-400">{t.code}</code>
              <StatusBadge status={t.active ? 'active' : 'inactive'} />
              <form action={approvalTypeToggleAction} className="ml-auto">
                <input type="hidden" name="code" value={t.code} />
                <input type="hidden" name="active" value={String(!t.active)} />
                <button className="text-xs text-blue-600 hover:underline">{t.active ? '停用' : '启用'}</button>
              </form>
            </div>
            <details>
              <summary className="text-xs text-slate-500 cursor-pointer">表单字段（{((t.form_schema ?? []) as any[]).length}）与流转节点（{((t.node_template ?? []) as any[]).length}）</summary>
              <pre className="text-[11px] bg-slate-50 rounded p-2 mt-1 overflow-auto max-h-60">{JSON.stringify({ form_schema: t.form_schema, node_template: t.node_template }, null, 2)}</pre>
            </details>
          </Card>
        ))}
      </div>
    </div>
  );
}
