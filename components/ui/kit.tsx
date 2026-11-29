import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUp, ChevronRight } from 'lucide-react';

/** Bộ thành phần giao diện dùng chung cho các trang phân tích/tài chính: cùng khoảng cách, bo góc, đổ bóng và bảng màu. */
export const panel = 'rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]';
export const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50';

export function PageHeader({ icon, title, subtitle, actions, crumbs }: { icon?: ReactNode; title: string; subtitle?: ReactNode; actions?: ReactNode; crumbs?: { label: string; href?: string }[] }) {
  return (
    <header className="mb-5">
      {crumbs && crumbs.length > 0 && <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-1 text-xs text-slate-500">
        {crumbs.map((c, i) => <span key={i} className="inline-flex items-center gap-1">{i > 0 && <ChevronRight size={12} className="text-slate-300" />}{c.href ? <Link href={c.href} className="hover:text-blue-700 hover:underline">{c.label}</Link> : <span className="text-slate-700">{c.label}</span>}</span>)}</nav>}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          {icon && <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm">{icon}</div>}
          <div><h1 className="text-[22px] font-bold leading-tight tracking-tight text-slate-900">{title}</h1>{subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}</div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

export const Skeleton = ({ className = '' }: { className?: string }) => <div aria-hidden className={`animate-pulse rounded-lg bg-slate-100 ${className}`} />;

/** Chip tăng/giảm so với kỳ trước. */
export function Delta({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined) return null;
  const up = value >= 0;
  return <span className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${up ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>{up ? <ArrowUp size={11} /> : <ArrowDown size={11} />}{Math.abs(value)}%</span>;
}

const TONES = { blue: 'bg-blue-50 text-blue-700', green: 'bg-emerald-50 text-emerald-700', amber: 'bg-amber-50 text-amber-700', red: 'bg-red-50 text-red-700', violet: 'bg-violet-50 text-violet-700', slate: 'bg-slate-100 text-slate-600' } as const;
export type Tone = keyof typeof TONES;
export const toneOf = (t: Tone) => TONES[t];

export function StatCard({ label, value, sub, delta, tone = 'blue', icon, onClick, active, hint }: { label: string; value: ReactNode; sub?: ReactNode; delta?: number | null; tone?: Tone; icon?: ReactNode; onClick?: () => void; active?: boolean; hint?: string }) {
  const body = (<>
    <div className="flex items-center justify-between gap-2"><span className="text-[13px] font-medium text-slate-500" title={hint}>{label}</span>{icon && <span className={`grid h-8 w-8 place-items-center rounded-lg ${TONES[tone]}`}>{icon}</span>}</div>
    <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">{value}</div>
    <div className="mt-1.5 flex min-h-[20px] items-center gap-2 text-xs text-slate-500"><Delta value={delta} />{sub}</div></>);
  const cls = `${panel} p-4 text-left ${active ? 'border-blue-500 ring-2 ring-blue-100' : ''}`;
  return onClick ? <button type="button" onClick={onClick} className={`${cls} transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md ${focusRing}`}>{body}</button> : <div className={cls}>{body}</div>;
}

export function Pills<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex rounded-xl bg-slate-100 p-1">
      {options.map(o => <button key={o.value} role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)} className={`rounded-lg px-3 py-1.5 text-[13px] font-medium transition ${focusRing} ${value === o.value ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>{o.label}</button>)}
    </div>
  );
}

export const selectCls = `h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 shadow-sm ${focusRing}`;
export const ghostBtn = `inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50 ${focusRing}`;
export const ErrorBanner = ({ children }: { children: ReactNode }) => <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{children}</p>;
