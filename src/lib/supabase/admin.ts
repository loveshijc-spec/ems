import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

/** 服务端管理客户端：仅用于管理员动作（建号/停用），不暴露给浏览器 */
export function createAdminClient() {
  const store = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll: () => {},
      },
    },
  );
}
