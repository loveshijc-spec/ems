import { createClient } from '@/lib/supabase/server';
import { requirePerm } from '@/lib/session';
import { Card, PageHeader, Table, Empty, ErrorBanner, Money } from '@/components/ui';

export default async function MyPayroll({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const sp = await searchParams;
  const s = await requirePerm('pay.self');
  const sb = createClient();

  // 仅能看到自己的薪资单（RLS 同样兜底）
  const { data: slips } = await sb
    .from('payslips')
    .select('*, payroll_periods(year_month, status)')
    .eq('user_id', s.userId)
    .order('created_at', { ascending: false });

  return (
    <div>
      <PageHeader title="我的薪资" desc="仅本人可见 · 每月核算后发布" />
      <ErrorBanner msg={sp.error} />
      {(slips ?? []).length === 0 ? (
        <Empty text="暂无薪资数据" />
      ) : (
        <div className="space-y-3">
          {(slips ?? []).map((p: any) => (
            <Card key={p.id}>
              <div className="flex items-center justify-between mb-2">
                <div className="font-medium">{p.payroll_periods?.year_month ?? ''} 工资单</div>
                <div className="text-xs text-slate-400">{p.payroll_periods?.status === 'sealed' ? '已封存' : '草稿'}</div>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
                <div>税前合计 <Money v={p.gross} /></div>
                <div>个人社保 <Money v={p.social_personal} /></div>
                <div>个人所得税 <Money v={p.tax} /></div>
                <div className="font-bold text-green-700">实发 <Money v={p.net} /></div>
              </div>
              <details className="mt-2 text-xs text-slate-500">
                <summary className="cursor-pointer">明细</summary>
                <pre className="mt-1 whitespace-pre-wrap">{JSON.stringify(p.lines, null, 2)}</pre>
              </details>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
