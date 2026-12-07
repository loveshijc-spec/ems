import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deriveInStatus, deriveOutStatus, isodow, isWorkday } from '../../src/core/att.ts';

const shift = { start_time: '09:00', end_time: '18:00', grace_minutes: 10 };

test('迟到/正常/缺卡', () => {
  assert.equal(deriveInStatus(shift, '2026-01-05T09:05:00+08:00'), 'normal');
  assert.equal(deriveInStatus(shift, '2026-01-05T09:10:00+08:00'), 'normal');
  assert.equal(deriveInStatus(shift, '2026-01-05T09:10:01+08:00'), 'late');
  assert.equal(deriveInStatus(shift, null), 'missing');
});

test('早退/正常', () => {
  assert.equal(deriveOutStatus(shift, '2026-01-05T18:00:00+08:00'), 'normal');
  assert.equal(deriveOutStatus(shift, '2026-01-05T17:50:00+08:00'), 'normal');
  assert.equal(deriveOutStatus(shift, '2026-01-05T17:49:00+08:00'), 'early');
  assert.equal(deriveOutStatus(shift, null), 'missing');
});

test('ISO 星期', () => {
  assert.equal(isodow('2026-01-05'), 1); // 周一
  assert.equal(isodow('2026-01-10'), 6); // 周六
  assert.equal(isodow('2026-01-11'), 7); // 周日
  assert.equal(isWorkday('2026-01-05', [1, 2, 3, 4, 5]), true);
  assert.equal(isWorkday('2026-01-10', [1, 2, 3, 4, 5]), false);
});
