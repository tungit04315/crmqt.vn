'use client';
import { ApiError } from '@/lib/api';
import { progressColor } from '@/lib/task-core';
import { P_STATUS_COLOR, P_STATUS_LABEL, type PStatus } from '@/lib/project-core';

export const PStatusBadge = ({ s }: { s: PStatus }) => <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${P_STATUS_COLOR[s]}`}>{P_STATUS_LABEL[s]}</span>;
/** Thanh tiến độ: đỏ → xanh lá theo %, cùng kiểu với tiến độ công việc. */
export function ProgressBar({ pct, slim }: { pct: number; slim?: boolean }) {
  const p = Math.max(0, Math.min(100, pct)), color = progressColor(p);
  return (<div className="flex items-center gap-2"><div className={`${slim ? 'h-1.5' : 'h-2'} min-w-[60px] flex-1 overflow-hidden rounded-full bg-slate-100`} role="progressbar" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full transition-all" style={{ width: `${p}%`, background: color }} /></div>
    <span className="w-9 text-right text-xs font-semibold tabular-nums" style={{ color }}>{p}%</span></div>);
}
export const errMsg = (e: unknown, fallback = 'Có lỗi xảy ra. Vui lòng thử lại.') => (e instanceof ApiError ? e.message : fallback);
export const btn = 'inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-sm font-medium disabled:opacity-60';
export const Empty = ({ children }: { children: React.ReactNode }) => <p className="p-6 text-center text-sm text-slate-500">{children}</p>;
export const HIST_META: Record<string, [string, string]> = { created: ['Lập dự án', '#3b82f6'], updated: ['Cập nhật thông tin', '#64748b'], status: ['Đổi trạng thái', '#8b5cf6'], phases: ['Cập nhật giai đoạn', '#14b8a6'], deleted: ['Xóa dự án', '#ef4444'] };
