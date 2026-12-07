// 累计预扣个税（简化口径，非官方）：月度应纳税所得额 = 税前 - 个人社保 - 5000
// 累计后按 7 级超额累进，减此前已扣税
export type Bracket = { level: number; floor: number; ceiling: number | null; rate: number; quick: number };

export const BRACKETS: Bracket[] = [
  { level: 1, floor: 0, ceiling: 36000, rate: 0.03, quick: 0 },
  { level: 2, floor: 36000, ceiling: 144000, rate: 0.1, quick: 2520 },
  { level: 3, floor: 144000, ceiling: 300000, rate: 0.2, quick: 16920 },
  { level: 4, floor: 300000, ceiling: 420000, rate: 0.25, quick: 31920 },
  { level: 5, floor: 420000, ceiling: 660000, rate: 0.3, quick: 52920 },
  { level: 6, floor: 660000, ceiling: 960000, rate: 0.35, quick: 85920 },
  { level: 7, floor: 960000, ceiling: null, rate: 0.45, quick: 181920 },
];

export const EXEMPTION = 5000;

export function monthlyTaxable(gross: number, socialPersonal: number): number {
  return Math.max(0, round2(gross - socialPersonal - EXEMPTION));
}

export function bracketOf(cumulative: number): Bracket {
  const b = BRACKETS.find(
    (b) => cumulative >= b.floor && (b.ceiling === null || cumulative < b.ceiling),
  );
  return b ?? BRACKETS[0];
}

/** 全年逐月计算：入参为每月 monthlyTaxable，返回每月应扣税额 */
export function calcMonthlyTaxes(monthlyTaxables: number[]): number[] {
  let cum = 0;
  let paid = 0;
  return monthlyTaxables.map((t) => {
    cum += t;
    const b = bracketOf(cum);
    const total = round2(cum * b.rate - b.quick);
    const tax = Math.max(0, round2(total - paid));
    paid += tax;
    return tax;
  });
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}
