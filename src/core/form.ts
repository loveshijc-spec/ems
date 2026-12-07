// 动态表单校验（提交前预检；后端 fn_submit_approval 再次校验必填）
export type FieldOption = { label: string; value: string };
export type FormField = {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'number' | 'date' | 'datetime' | 'select' | 'asset';
  required?: boolean;
  options?: FieldOption[];
};
export type FormSchema = FormField[];

export function missingRequired(schema: FormSchema, values: Record<string, unknown>): string[] {
  return schema
    .filter((f) => f.required)
    .filter((f) => values[f.key] === undefined || values[f.key] === null || String(values[f.key]).trim() === '')
    .map((f) => f.label);
}

export function invalidFields(schema: FormSchema, values: Record<string, unknown>): string[] {
  const bad: string[] = [];
  for (const f of schema) {
    const v = values[f.key];
    if (v === undefined || v === null || String(v).trim() === '') continue;
    if (f.type === 'number' && Number.isNaN(Number(v))) bad.push(f.label);
    if (f.type === 'select' && f.options && !f.options.some((o) => o.value === v)) bad.push(f.label);
    if ((f.type === 'date' || f.type === 'datetime') && Number.isNaN(new Date(String(v)).getTime())) bad.push(f.label);
  }
  return bad;
}

export function validate(schema: FormSchema, values: Record<string, unknown>): string | null {
  const miss = missingRequired(schema, values);
  const bad = invalidFields(schema, values);
  if (miss.length) return `必填项缺失：${miss.join('、')}`;
  if (bad.length) return `格式错误：${bad.join('、')}`;
  return null;
}
