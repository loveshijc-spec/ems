import Link from 'next/link';
import { loginAction } from '@/app/actions/auth';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const sp = await searchParams;
  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-100 px-4">
      <div className="w-full max-w-sm bg-white rounded-xl shadow p-8">
        <h1 className="text-xl font-bold text-center mb-1">通用管理系统</h1>
        <p className="text-xs text-slate-500 text-center mb-6">企业内部办公 · 演示环境</p>
        {sp.error && (
          <div className="mb-4 rounded bg-red-50 text-red-700 text-sm px-3 py-2">{sp.error}</div>
        )}
        <form action={loginAction} className="space-y-3">
          <input type="hidden" name="next" value={sp.next ?? '/dashboard'} />
          <div>
            <label className="block text-sm mb-1 text-slate-600">邮箱</label>
            <input
              name="email"
              type="email"
              required
              autoComplete="username"
              className="w-full border rounded px-3 py-2 text-sm"
              placeholder="you@demo.ems"
            />
          </div>
          <div>
            <label className="block text-sm mb-1 text-slate-600">密码</label>
            <input
              name="password"
              type="password"
              required
              autoComplete="current-password"
              className="w-full border rounded px-3 py-2 text-sm"
            />
          </div>
          <button className="w-full bg-blue-600 text-white rounded py-2 text-sm font-medium hover:bg-blue-700">
            登录
          </button>
        </form>
        <p className="text-xs text-slate-400 mt-6 text-center">
          演示账号见 DEPLOY.md · 首次使用请联系管理员开通
        </p>
        <div className="mt-2 text-center">
          <Link href="/api/health" className="text-xs text-slate-400 hover:underline">
            系统状态
          </Link>
        </div>
      </div>
    </main>
  );
}
