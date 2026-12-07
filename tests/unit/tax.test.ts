import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BRACKETS, monthlyTaxable, bracketOf, calcMonthlyTaxes, round2 } from '../../src/core/tax.ts';

test('round2 基本舍入', () => {
  assert.equal(round2(1.005), 1.01);
  assert.equal(round2(2.675), 2.68);
  assert.equal(round2(10), 10);
});

test('月度应纳税所得额', () => {
  assert.equal(monthlyTaxable(10000, 800), 4200);
  assert.equal(monthlyTaxable(5000, 800), 0);
  assert.equal(monthlyTaxable(3000, 800), 0);
});

test('税级定位', () => {
  assert.equal(bracketOf(0).level, 1);
  assert.equal(bracketOf(36000).level, 2);
  assert.equal(bracketOf(35999).level, 1);
  assert.equal(bracketOf(999999).level, 7);
});

test('全年累计预扣：跳档月税额上升，年度总额=累计口径', () => {
  const taxes = calcMonthlyTaxes(Array(12).fill(30000));
  // 1月 3%（累计3万），2月累计6万跳10%档 → 当月补缴
  assert.equal(taxes[0], 900);
  assert.equal(taxes[1], 2580);
  assert.ok(taxes[2] > taxes[1]);
  // 全年总额 = 累计口径总额（paid 累计恰为总额）
  const total = taxes.reduce((a, b) => a + b, 0);
  const b = bracketOf(360000);
  assert.equal(round2(total), round2(360000 * b.rate - b.quick));
});

test('税额非负：低薪12月总额=年度累计口径', () => {
  const taxes = calcMonthlyTaxes(Array(12).fill(5000));
  assert.ok(taxes.every((t) => t >= 0));
  assert.equal(taxes[0], 150);
  const total = taxes.reduce((a, b) => a + b, 0);
  assert.equal(round2(total), round2(60000 * 0.1 - 2520));
});

test('应纳税所得为0时全年0税', () => {
  const taxes = calcMonthlyTaxes(Array(12).fill(0));
  assert.ok(taxes.every((t) => t === 0));
});

test('税级表连续性', () => {
  for (let i = 1; i < BRACKETS.length; i++) {
    assert.equal(BRACKETS[i].floor, BRACKETS[i - 1].ceiling);
  }
  assert.equal(BRACKETS[BRACKETS.length - 1].ceiling, null);
});
