import { createClient } from '@/lib/supabase/server';
import { requireSession } from '@/lib/session';
import { PageHeader, Card, DDate } from '@/components/ui';
import { logoutAction } from '@/app/actions/auth';

export default async function Settings() {
  const s = await requireSession();
  const sb = createClient();
  const { data: me } = await sb
    .from('profiles')
    .select('*, org_units(name), positions(name)')
    .eq('id', s.userId)
    .maybeSingle();
  const roles = (s.scopes ?? []).map((r) => r.role_code).join('、');

  return (
    <div className="max-w-xl">
      <PageHeader title="个人设置" desc="账号信息（修改请走审批或联系管理员）" />
      <Card className="mb-4">
        <dl className="grid grid-cols-2 gap-y-2 text-sm">
          <dt className="text-slate-400">姓名</dt><dd>{me?.full_name ?? '-'}</dd>
          <dt className="text-slate-400">邮箱</dt><dd>{s.email}</dd>
          <dt className="text-slate-400">手机</dt><dd>{me?.phone ?? '-'}</dd>
          <dt className="text-slate-400">部门</dt><dd>{me?.org_units?.name ?? '-'}</dd>
          <dt className="text-slate-400">岗位</dt><dd>{me?.positions?.name ?? '-'}</dd>
          <dt className="text-slate-400">入职日期</dt><dd><DDate v={me?.hired_at} /></dd>
          <dt className="text-slate-400">角色</dt><dd className="text-xs">{roles}</dd>
          <dt className="text-slate-400">权限点数</dt><dd>{s.perms.length}</dd>
        </dl>
      </Card>
      <Card>
        <div className="text-sm text-slate-500 mb-2">其他</div>
        <form action={logoutAction}>
          <button className="btn-danger">退出登录</button>
        </form>
      </Card>
    </div>
  );
}
