'use client';
import type { ReactNode } from 'react';
import { Loader2, type LucideIcon } from 'lucide-react';

/** Thành phần biểu mẫu dùng chung (trước đây được định nghĩa lặp ở từng component) */
export const inp = 'h-10 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500';
export const area = 'min-h-[80px] w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 shadow-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';
export const newRequestId = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}-0000`);
/** Chuỗi số → hiển thị có dấu phân cách nghìn */
export const fmtNum = (n: string) => (n ? Number(n).toLocaleString('vi-VN') : '');
export const Group = ({ title, children }: { title: string; children: ReactNode }) => <fieldset className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4"><legend className="rounded-full bg-blue-50 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-blue-700">{title}</legend><div className="grid gap-3 md:grid-cols-2">{children}</div></fieldset>;
export const L = ({ t, children, wide, hint }: { t: string; children: ReactNode; wide?: boolean; hint?: ReactNode }) => <label className={`block text-xs font-semibold text-slate-700 ${wide ? 'md:col-span-2' : ''}`}>{t}<div className="mt-1 font-normal">{children}</div>{hint && <span className="mt-1 block font-normal text-slate-400">{hint}</span>}</label>;
export const Alert = ({ children }: { children: ReactNode }) => <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-600">{children}</div>;
export const FormFooter = ({ busy, label, onClose, danger }: { busy: boolean; label: string; onClose: () => void; danger?: boolean }) => (<div className="flex justify-end gap-2 pt-2"><button type="button" onClick={onClose} className="h-10 rounded-md border border-slate-200 px-4 text-sm">Hủy</button>
  <button disabled={busy} className={`flex h-10 items-center gap-2 rounded-md px-5 text-sm font-medium text-white disabled:opacity-70 ${danger ? 'bg-red-600' : 'bg-blue-600'}`}>{busy && <Loader2 size={15} className="animate-spin" />}{label}</button></div>);

/** Thẻ nhóm trường của biểu mẫu dạng trang: tiêu đề có biểu tượng màu, nội dung lưới 2 cột. */
export function FormCard({ icon: Icon, title, sub, tone = 'blue', children }: { icon: LucideIcon; title: string; sub?: string; tone?: 'blue' | 'emerald' | 'amber' | 'slate' | 'violet'; children: ReactNode }) {
  const c = { blue: 'bg-blue-50 text-blue-600', emerald: 'bg-emerald-50 text-emerald-600', amber: 'bg-amber-50 text-amber-600', slate: 'bg-slate-100 text-slate-600', violet: 'bg-violet-50 text-violet-600' }[tone];
  return (<section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
    <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50/60 px-5 py-3.5"><span className={`grid h-9 w-9 place-items-center rounded-xl ${c}`}><Icon size={18} /></span>
      <div><h2 className="text-sm font-semibold text-slate-900">{title}</h2>{sub && <p className="text-xs text-slate-500">{sub}</p>}</div></div>
    <div className="grid gap-4 p-5 md:grid-cols-2">{children}</div></section>);
}
