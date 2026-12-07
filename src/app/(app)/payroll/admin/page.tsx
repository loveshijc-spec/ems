import { createClient } from '@/lib/supabase/server';
import { requirePerm } from '@/lib/session';
import { PageHeader, Table, Empty, ErrorBanner, OkBanner, Money, Card, Field } from '@/components/ui';
import { payrollGenerateAction, payrollSealAction, salaryUpsertAction } from '@/app/actions/payroll';

export default async function PayrollAdmin({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string; month?: string }>;
}) {
  const sp = await searchParams;
  await requirePerm('pay.admin');
  const sb = createClient();
  const month = sp.month ?? new Date().toISOString().slice(0, 7);

  const [{ data: periods }, { data: slips }, { data: members }, { data: items }, { data: salaries }] = await Promise.all([
    sb.from('payroll_periods').select('*').order('year_month', { ascending: false }).limit(12),
    sb.from('payslips').select('*, profiles(full_name)').eq('period_id', (await sb.from('payroll_periods').select('id').eq('year_month', month).maybeSingle()).data?.id ?? '00000000-0000-0000-0000-000000000000'),
    sb.from('profiles').select('id, full_name').eq('is_active', true),
    sb.from('salary_items').select('code, name').eq('active', true),
    sb.from('employee_salaries').select('*, profiles(full_name)'),
  ]);

  const cur = (periods ?? []).find((p: any) => p.year_month === month);

  return (
    <div>
      <PageHeader
        title="薪资管理"
        desc="生成 → 核对 → 封存；封存后不可改（含累计预扣个税）"
        actions={
          <form className="flex gap-2 items-center">
            <input type="month" name="month" defaultValue={month} className="input !w-auto" />
            <button className="btn-ghost">查看</button>
          </form>
        }
      />
      <ErrorBanner msg={sp.error} />
      <OkBanner msg={sp.ok} />

      <Card className="mb-4">
        <div className="flex items-center gap-2 flex-wrap text-sm">
          <span className="font-medium">{month}</span>
          <span>{cur ? (cur.status === 'sealed' ? '已封存' : `草稿（${cur.generated_at ? '已生成' : '未生成'}）`) : '未生成'}</span>
          <div className="flex gap-2 ml-auto">
            <form action={payrollGenerateAction}>
              <input type="hidden" name="month" value={month} />
              <button className="btn-primary" disabled={cur?.status === 'sealed'}>生成/重算</button>
            </form>
            <form action={payrollSealAction}>
              <input type="hidden" name="month" value={month} />
              <button className="btn-danger" disabled={!cur || cur.status === 'sealed'}>封存</button>
            </form>
          </div>
        </div>
      </Card>

      <div className="mb-4">
        <div className="text-sm font-medium mb-2">{month} 工资表（{slips.length} 人）</div>
        {slips.length === 0 ? (
          <Empty text="尚未生成" />
        ) : (
          <Table head={['员工', '税前', '加班费', '个人社保', '个税', '实发', '明细']}>
            {slips.map((p: any) => (
              <tr key={p.id}>
                <td className="td">{p.profiles?.full_name ?? '-'}</td>
                <td className="td"><Money v={p.gross} /></td>
                <td className="td"><Money v={p.overtime_pay} /></td>
                <td className="td"><Money v={p.social_personal} /></td>
                <td className="td"><Money v={p.tax} /></td>
                <td className="td font-bold"><Money v={p.net} /></td>
                <td className="td">
                  <details className="text-xs">
                    <summary className="cursor-pointer text-slate-400">查看</summary>
                    <pre className="whitespace-pre-wrap max-w-xs">{JSON.stringify(p.lines, null, 1)}</pre>
                  </details>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </div>

      <Card className="mb-4">
        <div className="text-sm font-medium mb-2">员工薪资标准（生效值）</div>
        <form action={salaryUpsertAction} className="grid md:grid-cols-5 gap-2 items-end">
          <Field label="员工">
            <select name="user_id" required className="input">
              <option value="" disabled>选择</option>
              {(members ?? []).map((m: any) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
            </select>
          </Field>
          <Field label="薪资项">
            <select name="item_code" required className="input">
              {(items ?? []).map((i: any) => <option key={i.code} value={i.code}>{i.name}</option>)}
            </select>
          </Field>
          <Field label="月金额">
            <input name="amount" type="number" step="0.01" required className="input" />
          </Field>
          <div className="md:col-span-2 flex items-end">
            <button className="btn-primary">保存</button>
          </div>
        </form>
        <div className="mt-3">
          <Table head={['员工', '项目', '月额', '生效日']}>
            {(salaries ?? []).map((r: any) => (
              <tr key={r.id}>
                <td className="td">{r.profiles?.full_name ?? '-'}</td>
                <td className="td">{r.item_code}</td>
                <td className="td"><Money v={r.amount} /></td>
                <td className="td">{r.effective_from}</td>
              </tr>
            ))}
          </Table>
        </div>
      </Card>

      <div>
        <div className="text-sm font-medium mb-2">历史期间</div>
        <Table head={['月份', '状态', '生成时间', '封存时间']}>
          {(periods ?? []).map((p: any) => (
            <tr key={p.id}>
              <td className="td">{p.year_month}</td>
              <td className="td">{p.status === 'sealed' ? '已封存' : '草稿'}</td>
              <td className="td text-xs">{p.generated_at?.slice(0, 16)?.replace('T', ' ') ?? '-'}</td>
              <td className="td text-xs">{p.sealed_at?.slice(0, 16)?.replace('T', ' ') ?? '-'}</td>
            </tr>
          ))}
        </Table>
      </div>
    </div>
  );
}
