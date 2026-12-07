import { createClient } from '@/lib/supabase/server';
import { requirePerm } from '@/lib/session';
import { PageHeader, Card, Empty, ErrorBanner, Field, Table } from '@/components/ui';
import { roomBookAction, roomCancelAction } from '@/app/actions/adminops';

export default async function RoomsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; day?: string }>;
}) {
  const sp = await searchParams;
  await requirePerm('room.read');
  const sb = createClient();
  const day = sp.day ?? new Date().toISOString().slice(0, 10);

  const [roomsRes, booksRes] = await Promise.all([
    sb.from('meeting_rooms').select('*').order('name'),
    sb.from('room_bookings').select('*, meeting_rooms(name), profiles(full_name)').gte('start_at', `${day}T00:00:00+08:00`).lte('start_at', `${day}T23:59:59+08:00`).order('start_at'),
  ]);

  return (
    <div>
      <PageHeader
        title="会议室"
        desc={`${day} 的预订情况`}
        actions={
          <form className="flex gap-2 items-center">
            <input type="date" name="day" defaultValue={day} className="input !w-auto" />
            <button className="btn-ghost">切换日期</button>
          </form>
        }
      />
      <ErrorBanner msg={sp.error} />

      <div className="grid md:grid-cols-2 gap-4 mb-4">
        {(roomsRes.data ?? []).map((r: any) => (
          <Card key={r.id}>
            <div className="flex justify-between items-baseline mb-1">
              <div className="font-medium">{r.name}</div>
              <div className="text-xs text-slate-400">{r.capacity}人 · {r.location}</div>
            </div>
            <div className="text-xs text-slate-400 mb-2">{r.devices ?? ''}</div>
            <ul className="text-sm space-y-1">
              {(booksRes.data ?? []).filter((b: any) => b.room_id === r.id).map((b: any) => (
                <li key={b.id} className="flex items-center gap-2">
                  <span className="text-xs tabular-nums text-slate-500">
                    {String(b.start_at).slice(11, 16)}-{String(b.end_at).slice(11, 16)}
                  </span>
                  <span className="flex-1 truncate">{b.title}</span>
                  <span className="text-xs text-slate-400">{(b as any).profiles?.full_name ?? ''}</span>
                </li>
              ))}
              {(booksRes.data ?? []).filter((b: any) => b.room_id === r.id).length === 0 && (
                <li className="text-xs text-slate-300">当日空闲</li>
              )}
            </ul>
          </Card>
        ))}
        {(roomsRes.data ?? []).length === 0 && <Empty text="未配置会议室" />}
      </div>

      <Card className="mb-4">
        <div className="text-sm font-medium mb-2">预订会议室</div>
        <form action={roomBookAction} className="grid md:grid-cols-6 gap-2 items-end">
          <Field label="会议室">
            <select name="room_id" required className="input">
              {(roomsRes.data ?? []).map((r: any) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </Field>
          <Field label="日期"><input name="day" type="date" required defaultValue={day} className="input" /></Field>
          <Field label="开始"><input name="start" type="time" required defaultValue="14:00" className="input" /></Field>
          <Field label="结束"><input name="end" type="time" required defaultValue="15:00" className="input" /></Field>
          <Field label="主题"><input name="title" className="input" /></Field>
          <div><button className="btn-primary">预订</button></div>
        </form>
      </Card>

      <div>
        <div className="text-sm font-medium mb-2">我的预订</div>
        <MyBookings />
      </div>
    </div>
  );
}

async function MyBookings() {
  const sb = createClient();
  const { data } = await sb.from('room_bookings').select('*, meeting_rooms(name)').gte('start_at', new Date().toISOString()).order('start_at').limit(10);
  const rows = (data ?? []);
  if (rows.length === 0) return <Empty text="暂无即将开始的预订" />;
  return (
    <Table head={['会议室', '主题', '开始', '结束', '']}>
      {rows.map((b: any) => (
        <tr key={b.id}>
          <td className="td">{b.meeting_rooms?.name ?? '-'}</td>
          <td className="td">{b.title}</td>
          <td className="td text-xs">{String(b.start_at).slice(0, 16).replace('T', ' ')}</td>
          <td className="td text-xs">{String(b.end_at).slice(0, 16).replace('T', ' ')}</td>
          <td className="td">
            <form action={roomCancelAction}>
              <input type="hidden" name="id" value={b.id} />
              <button className="text-xs text-red-500 hover:underline">取消</button>
            </form>
          </td>
        </tr>
      ))}
    </Table>
  );
}
