import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { requireSession } from '@/lib/session';
import { PageHeader, Empty, Card, DTime } from '@/components/ui';

export default async function Notifications() {
  const s = await requireSession();
  const sb = createClient();

  const { data: rows } = await sb
    .from('notifications')
    .select('*')
    .eq('user_id', s.userId)
    .order('created_at', { ascending: false })
    .limit(50);

  const unread = (rows ?? []).filter((r: any) => !r.read_at).map((r: any) => r.id);
  if (unread.length) {
    await sb.from('notifications').update({ read_at: new Date().toISOString() }).in('id', unread);
  }

  return (
    <div>
      <PageHeader title="通知" desc="打开即全部标记已读" />
      {rows.length === 0 ? <Empty text="暂无通知" /> : (
        <div className="space-y-2">
          {rows.map((n: any) => {
            const inner = (
              <Card className={`${!n.read_at ? 'border-blue-300 bg-blue-50/40' : ''}`}>
                <div className="flex items-baseline gap-2">
                  <span className="text-sm font-medium">{n.title}</span>
                  {!n.read_at && <span className="badge bg-blue-600 text-white">新</span>}
                  <span className="ml-auto text-xs text-slate-400"><DTime v={n.created_at} /></span>
                </div>
                {n.body && <div className="text-xs text-slate-500 mt-1">{n.body}</div>}
              </Card>
            );
            return n.link ? (
              <Link key={n.id} href={n.link}>{inner}</Link>
            ) : (
              <div key={n.id}>{inner}</div>
            );
          })}
        </div>
      )}
    </div>
  );
}
