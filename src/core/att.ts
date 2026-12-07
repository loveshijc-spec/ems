// 考勤状态推导（展示口径；数据库以写入时状态为准）
export type ShiftLike = { start_time: string; end_time: string; grace_minutes: number };
export type Workday = { date: string; required: boolean; check_in: string | null; check_out: string | null };

function minutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function toMinutes(iso: string): number {
  const d = new Date(iso);
  return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
}

export function deriveInStatus(shift: ShiftLike, checkIn: string | null): 'normal' | 'late' | 'missing' {
  if (!checkIn) return 'missing';
  return toMinutes(checkIn) > minutesOf(shift.start_time) + shift.grace_minutes ? 'late' : 'normal';
}

export function deriveOutStatus(shift: ShiftLike, checkOut: string | null): 'normal' | 'early' | 'missing' {
  if (!checkOut) return 'missing';
  return toMinutes(checkOut) < minutesOf(shift.end_time) - shift.grace_minutes ? 'early' : 'normal';
}

/** ISO 星期：1=周一 … 7=周日 */
export function isodow(dateIso: string): number {
  const d = new Date(dateIso + 'T00:00:00');
  const dow = d.getDay();
  return dow === 0 ? 7 : dow;
}

export function isWorkday(dateIso: string, workdays: number[]): boolean {
  return workdays.includes(isodow(dateIso));
}
