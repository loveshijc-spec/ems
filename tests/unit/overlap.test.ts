import { test } from 'node:test';
import assert from 'node:assert/strict';
import { overlaps, findConflict } from '../../src/core/overlap.ts';

const T = (s: string) => `2026-01-05T${s}:00+08:00`;

test('相邻时段不冲突', () => {
  assert.equal(overlaps(T('09:00'), T('10:00'), T('10:00'), T('11:00')), false);
  assert.equal(overlaps(T('09:00'), T('10:00'), T('08:00'), T('09:00')), false);
});

test('交错冲突', () => {
  assert.equal(overlaps(T('09:00'), T('10:30'), T('10:00'), T('11:00')), true);
  assert.equal(overlaps(T('10:00'), T('11:00'), T('09:00'), T('10:30')), true);
  assert.equal(overlaps(T('09:30'), T('10:30'), T('09:00'), T('11:00')), true);
});

test('非法时段抛错', () => {
  assert.throws(() => overlaps(T('10:00'), T('09:00'), T('09:00'), T('10:00')));
});

test('findConflict 返回首个冲突', () => {
  const bs = [
    { start_at: T('09:00'), end_at: T('10:00') },
    { start_at: T('14:00'), end_at: T('15:00') },
  ];
  assert.equal(findConflict(T('09:30'), T('10:30'), bs), bs[0]);
  assert.equal(findConflict(T('10:00'), T('11:00'), bs), null);
});
