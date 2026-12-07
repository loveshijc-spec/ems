import { test } from 'node:test';
import assert from 'node:assert/strict';
import { missingRequired, validate } from '../../src/core/form.ts';
import type { FormSchema } from '../../src/core/form.ts';

const schema: FormSchema = [
  { key: 'leave_type', label: '请假类型', type: 'select', required: true, options: [{ label: '事假', value: '事假' }] },
  { key: 'start_at', label: '开始时间', type: 'datetime', required: true },
  { key: 'amount', label: '金额', type: 'number', required: false },
  { key: 'reason', label: '事由', type: 'textarea', required: true },
];

test('必填缺失汇总', () => {
  assert.deepEqual(missingRequired(schema, { amount: 5 }), ['请假类型', '开始时间', '事由']);
  assert.deepEqual(missingRequired(schema, { leave_type: '事假', start_at: 'x', reason: ' ', amount: null }), ['事由']);
});

test('validate 返回错误信息', () => {
  assert.match(validate(schema, {})!, /必填项缺失/);
  assert.equal(validate(schema, { leave_type: '事假', start_at: '2026-01-01 09:00', reason: 'ok' }), null);
  assert.match(validate(schema, { leave_type: '病假', start_at: '2026-01-01', reason: 'r', amount: 'abc' })!, /金额/);
  assert.match(validate(schema, { leave_type: '乱填', start_at: '2026-01-01', reason: 'r' })!, /请假类型/);
});
