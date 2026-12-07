import { NextResponse } from 'next/server';

export async function GET() {
  const ok =
    !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return NextResponse.json(
    {
      ok,
      app: '通用管理系统',
      time: new Date().toISOString(),
      // 服务端密钥绝不返回
      hasServiceKey: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
    },
    { status: ok ? 200 : 500 },
  );
}
