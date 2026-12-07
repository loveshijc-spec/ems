// 会议室预订冲突判定（纯函数；数据库 fn_book_room 有同样的最终校验）
export function overlaps(
  aStart: Date | string,
  aEnd: Date | string,
  bStart: Date | string,
  bEnd: Date | string,
): boolean {
  const a1 = new Date(aStart).getTime();
  const a2 = new Date(aEnd).getTime();
  const b1 = new Date(bStart).getTime();
  const b2 = new Date(bEnd).getTime();
  if (a2 <= a1 || b2 <= b1) throw new Error('结束时间必须晚于开始时间');
  return a1 < b2 && b1 < a2;
}

export function findConflict<T extends { start_at: string | Date; end_at: string | Date }>(
  start: Date | string,
  end: Date | string,
  bookings: T[],
): T | null {
  return bookings.find((b) => overlaps(start, end, b.start_at, b.end_at)) ?? null;
}
