import Link from 'next/link';
import { STATUS_LABELS } from '@/core/approval';

export function PageHeader({ title, desc, actions }: { title: string; desc?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between mb-4 gap-3">
      <div>
        <h1 className="text-lg font-bold">{title}</h1>
        {desc && <p className="text-xs text-slate-500 mt-0.5">{desc}</p>}
      </div>
      {actions && <div className="flex gap-2 flex-wrap justify-end">{actions}</div>}
    </div>
  );
}

export function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{children}</div>;
}

export function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto bg-white rounded-lg border border-slate-200">
      <table className="w-full min-w-[560px]">
        <thead>
          <tr>{head.map((h) => <th key={h} className="th">{h}</th>)}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Empty({ text = '暂无数据' }: { text?: string }) {
  return <div className="text-center text-sm text-slate-400 py-10">{text}</div>;
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    pending: 'bg-amber-100 text-amber-700', approved: 'bg-green-100 text-green-700',
    rejected: 'bg-red-100 text-red-700', withdrawn: 'bg-slate-100 text-slate-500',
    cancelled: 'bg-slate-100 text-slate-500', draft: 'bg-slate-100 text-slate-500',
    open: 'bg-blue-100 text-blue-700', closed: 'bg-slate-100 text-slate-500',
    active: 'bg-green-100 text-green-700', inactive: 'bg-slate-100 text-slate-500',
    idle: 'bg-slate-100 text-slate-600', in_use: 'bg-blue-100 text-blue-700',
    repair: 'bg-amber-100 text-amber-700', scrapped: 'bg-red-100 text-red-700',
    todo: 'bg-slate-100 text-slate-600', doing: 'bg-blue-100 text-blue-700',
    blocked: 'bg-red-100 text-red-700', done: 'bg-green-100 text-green-700',
    urgent: 'bg-red-100 text-red-700', high: 'bg-orange-100 text-orange-700',
    medium: 'bg-blue-100 text-blue-700', low: 'bg-slate-100 text-slate-500',
    paid: 'bg-green-100 text-green-700', overdue: 'bg-red-100 text-red-700',
    sealed: 'bg-slate-200 text-slate-600',
    normal: 'bg-green-100 text-green-700', late: 'bg-amber-100 text-amber-700',
    early: 'bg-amber-100 text-amber-700', missing: 'bg-red-100 text-red-700',
    published: 'bg-green-100 text-green-700', withdrawn_at: 'bg-slate-100 text-slate-500',
    new: 'bg-slate-100 text-slate-600', interview: 'bg-blue-100 text-blue-700',
    offer: 'bg-purple-100 text-purple-700', hired: 'bg-green-100 text-green-700',
    rejected_c: 'bg-red-100 text-red-700',
    prospecting: 'bg-slate-100 text-slate-600', qualified: 'bg-blue-100 text-blue-700',
    proposal: 'bg-indigo-100 text-indigo-700', negotiation: 'bg-amber-100 text-amber-700',
    won: 'bg-green-100 text-green-700', lost: 'bg-red-100 text-red-700',
    onsite: 'bg-blue-50 text-blue-600', phone: 'bg-slate-50 text-slate-600', video: 'bg-slate-50 text-slate-600',
  };
  return <span className={`badge ${map[status] ?? 'bg-slate-100 text-slate-600'}`}>{STATUS_LABELS[status] ?? status}</span>;
}

export function Money({ v }: { v: number | null | undefined }) {
  return <span className="tabular-nums">¥{Number(v ?? 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>;
}

export function DTime({ v }: { v: string | null | undefined }) {
  if (!v) return <span className="text-slate-400">-</span>;
  return <span className="tabular-nums whitespace-nowrap">{new Date(v).toLocaleString('zh-CN', { hour12: false })}</span>;
}

export function DDate({ v }: { v: string | null | undefined }) {
  if (!v) return <span className="text-slate-400">-</span>;
  return <span className="tabular-nums whitespace-nowrap">{String(v).slice(0, 10)}</span>;
}

export function ErrorBanner({ msg }: { msg?: string }) {
  if (!msg) return null;
  return <div className="mb-3 rounded bg-red-50 text-red-700 text-sm px-3 py-2">{msg}</div>;
}

export function OkBanner({ msg }: { msg?: string }) {
  if (!msg) return null;
  return <div className="mb-3 rounded bg-green-50 text-green-700 text-sm px-3 py-2">{msg}</div>;
}

export function Tabs({ tabs, current, base }: { tabs: { key: string; label: string }[]; current: string; base: string }) {
  return (
    <div className="flex gap-1 mb-4 overflow-x-auto">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={`${base}?tab=${t.key}`}
          className={`px-3 py-1.5 rounded text-sm whitespace-nowrap ${current === t.key ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}`}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="label">{label}</label>
      {children}
    </div>
  );
}
