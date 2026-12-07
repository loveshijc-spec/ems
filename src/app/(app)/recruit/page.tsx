import { createClient } from '@/lib/supabase/server';
import { requirePerm } from '@/lib/session';
import { Card, PageHeader, Table, Empty, ErrorBanner, StatusBadge, DTime, Field } from '@/components/ui';
import { jobSaveAction, candidateSaveAction, candidateMoveAction } from '@/app/actions/recruit';

const STAGES = [
  { key: 'new', label: '新建' },
  { key: 'screening', label: '筛选' },
  { key: 'interview', label: '面试' },
  { key: 'offer', label: 'Offer' },
  { key: 'hired', label: '入职' },
  { key: 'rejected', label: '淘汰' },
];

export default async function RecruitPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  const s = await requirePerm('recruit.read');
  const sb = createClient();
  const canAdmin = s.perms.includes('recruit.admin');

  const [{ data: jobs }, { data: cands }, { data: interviews }, { data: depts }, { data: offers }] = await Promise.all([
    sb.from('jobs').select('*, org_units(name)').order('created_at', { ascending: false }),
    sb.from('candidates').select('*, jobs(title)').order('created_at', { ascending: false }),
    sb.from('interviews').select('*, candidates(name)').order('scheduled_at', { ascending: false }).limit(20),
    sb.from('org_units').select('id, name').order('sort'),
    sb.from('offers').select('*, candidates(name), org_units(name)').order('created_at', { ascending: false }).limit(10),
  ]);

  return (
    <div>
      <PageHeader title="招聘" desc="职位 / 候选人 / 面试 / Offer" />
      <ErrorBanner msg={sp.error} />

      {canAdmin && (
        <div className="grid md:grid-cols-2 gap-3 mb-4">
          <details>
            <summary className="cursor-pointer text-sm text-blue-600 mb-2">+ 发布职位</summary>
            <Card>
              <form action={jobSaveAction} className="space-y-2">
                <Field label="职位 *"><input name="title" required className="input" /></Field>
                <Field label="部门">
                  <select name="dept_id" className="input">
                    {(depts ?? []).map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </Field>
                <Field label="人数"><input name="headcount" type="number" defaultValue={1} className="input" /></Field>
                <Field label="要求"><textarea name="requirements" rows={2} className="input" /></Field>
                <button className="btn-primary">发布</button>
              </form>
            </Card>
          </details>
          <details>
            <summary className="cursor-pointer text-sm text-blue-600 mb-2">+ 新增候选人</summary>
            <Card>
              <form action={candidateSaveAction} className="space-y-2">
                <Field label="应聘职位 *">
                  <select name="job_id" required className="input">
                    {(jobs ?? []).filter((j: any) => j.status === 'open').map((j: any) => <option key={j.id} value={j.id}>{j.title}</option>)}
                  </select>
                </Field>
                <Field label="姓名 *"><input name="name" required className="input" /></Field>
                <Field label="电话"><input name="phone" className="input" /></Field>
                <Field label="邮箱"><input name="email" className="input" /></Field>
                <Field label="来源"><input name="source" className="input" placeholder="内推/猎头/BOSS直聘" /></Field>
                <button className="btn-primary">保存</button>
              </form>
            </Card>
          </details>
        </div>
      )}

      <div className="mb-4">
        <div className="text-sm font-medium mb-2">在招职位（{jobs?.filter((j: any) => j.status === 'open').length ?? 0}）</div>
        {jobs.length === 0 ? <Empty /> : (
          <Table head={['职位', '部门', '人数', '状态', '要求']}>
            {jobs.map((j: any) => (
              <tr key={j.id}>
                <td className="td">{j.title}</td>
                <td className="td">{j.org_units?.name ?? '-'}</td>
                <td className="td">{j.headcount}</td>
                <td className="td"><StatusBadge status={j.status} /></td>
                <td className="td text-xs text-slate-500">{j.requirements ?? ''}</td>
              </tr>
            ))}
          </Table>
        )}
      </div>

      <div className="mb-4">
        <div className="text-sm font-medium mb-2">候选人看板</div>
        <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
          {STAGES.map((st) => {
            const list = (cands ?? []).filter((c: any) => c.stage === st.key);
            return (
              <Card key={st.key} className="!p-2">
                <div className="text-xs text-slate-500 mb-1.5 flex justify-between"><span>{st.label}</span><span>{list.length}</span></div>
                <div className="space-y-1.5">
                  {list.map((c: any) => (
                    <div key={c.id} className="border border-slate-100 rounded p-1.5 text-xs">
                      <div className="font-medium">{c.name}</div>
                      <div className="text-slate-400">{(c as any).jobs?.title ?? ''}</div>
                      {canAdmin && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {STAGES.filter((x) => x.key !== st.key).map((x) => (
                            <form action={candidateMoveAction} key={x.key}>
                              <input type="hidden" name="id" value={c.id} />
                              <input type="hidden" name="stage" value={x.key} />
                              <button className="text-[10px] text-slate-400 hover:text-blue-600">{x.label}</button>
                            </form>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                  {list.length === 0 && <div className="text-[10px] text-slate-300 text-center py-1">空</div>}
                </div>
              </Card>
            );
          })}
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <div className="text-sm font-medium mb-2">面试安排</div>
          {interviews?.length ? (
            <ul className="text-sm space-y-1.5">
              {interviews.map((iv: any) => (
                <li key={iv.id}>{(iv as any).candidates?.name ?? '-'} · <DTime v={iv.scheduled_at} /> · {iv.mode} · <StatusBadge status={iv.result} /></li>
              ))}
            </ul>
          ) : <Empty text="暂无面试" />}
        </Card>
        <Card>
          <div className="text-sm font-medium mb-2">Offer</div>
          {offers?.length ? (
            <ul className="text-sm space-y-1.5">
              {offers.map((o: any) => (
                <li key={o.id}>{(o as any).candidates?.name ?? '-'} · {o.position_name} · ¥{Number(o.salary_monthly).toLocaleString()} · <StatusBadge status={o.status} /></li>
              ))}
            </ul>
          ) : <Empty text="暂无 Offer" />}
        </Card>
      </div>
    </div>
  );
}
