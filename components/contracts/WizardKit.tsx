'use client';
import type { ReactNode } from 'react';
import { Building2, Check, CheckCircle2, ChevronLeft, ChevronRight, FileText, Landmark, Layers, Loader2, Plus, Trash2, UserRound, Wallet, type LucideIcon } from 'lucide-react';
import { FormCard } from '@/components/ui/form';

type Tone = 'blue' | 'emerald' | 'amber' | 'slate' | 'violet';
const META: Record<string, [LucideIcon, Tone, string]> = {
  'Thông tin hợp đồng': [FileText, 'blue', 'Khách hàng, ngày ký và số hợp đồng'],
  'Thông tin Bên A (khách hàng)': [UserRound, 'emerald', 'Bên thuê dịch vụ — tự điền từ hồ sơ khách hàng, có thể chỉnh sửa'],
  'Thông tin Bên B (doanh nghiệp)': [Building2, 'violet', 'Bên cung cấp dịch vụ và tài khoản nhận thanh toán'],
  'Nội dung & giá trị': [Wallet, 'amber', 'Phạm vi công việc, giá trị và điều khoản thanh toán'],
  'Danh mục tính năng website': [Layers, 'violet', 'Chọn tính năng đưa vào hợp đồng và mô tả chi tiết'],
  'Phương thức thanh toán': [Landmark, 'amber', 'Chia đợt và thời điểm thanh toán'],
  'Xem lại': [CheckCircle2, 'emerald', 'Kiểm tra lần cuối trước khi lưu'],
};
/** Thẻ nhóm trường: biểu tượng, màu và mô tả theo tiêu đề. Cùng chữ ký với Group cũ nên thay thế trực tiếp. */
export function Group({ title, children }: { title: string; children: ReactNode }) {
  const [Icon, tone, sub] = META[title] ?? [FileText, 'blue' as Tone, ''];
  return <FormCard icon={Icon} title={title} sub={sub || undefined} tone={tone}>{children}</FormCard>;
}

/** Thanh các bước: vòng tròn số, dấu ✓ khi xong, đường tiến độ. Nhãn chỉ hiện ở bước hiện tại trên điện thoại. */
export function Stepper({ labels, ix, onGo }: { labels: string[]; ix: number; onGo: (i: number) => void }) {
  const pct = labels.length > 1 ? Math.round((ix / (labels.length - 1)) * 100) : 100;
  return (<nav aria-label="Các bước soạn hợp đồng" className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
    <ol className="flex gap-1 overflow-x-auto p-2 [scrollbar-width:none]">{labels.map((l, i) => { const done = i < ix, cur = i === ix;
      return (<li key={l} className="min-w-0 flex-none sm:flex-1"><button type="button" disabled={i > ix} onClick={() => onGo(i)} aria-current={cur ? 'step' : undefined}
        className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left transition-colors ${cur ? 'bg-blue-50' : done ? 'hover:bg-slate-50' : ''} disabled:cursor-not-allowed`}>
        <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${cur ? 'bg-blue-600 text-white ring-4 ring-blue-100' : done ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-400'}`}>{done ? <Check size={14} strokeWidth={3} /> : i + 1}</span>
        <span className={`truncate text-[13px] ${cur ? 'inline font-semibold text-blue-700' : done ? 'hidden font-medium text-slate-700 sm:inline' : 'hidden text-slate-400 sm:inline'}`}>{l}</span></button></li>); })}</ol>
    <div className="h-1 bg-slate-100"><div className="h-full rounded-r-full bg-gradient-to-r from-blue-500 to-emerald-500 transition-[width] duration-500" style={{ width: `${pct}%` }} /></div></nav>);
}

/** Thanh thao tác dính đáy màn hình: nút lớn, dễ bấm trên điện thoại. */
export function ActionBar({ ix, total, onBack, backLabel, onNext, nextLabel, busy, final }: { ix: number; total: number; onBack: () => void; backLabel: string; onNext: () => void; nextLabel: string; busy?: boolean; final?: boolean }) {
  return (<div className="sticky bottom-0 z-10 -mx-3 -mb-3 mt-auto border-t border-slate-200 bg-white/90 px-3 py-3 backdrop-blur sm:-mx-4 sm:-mb-4 sm:px-4">
    <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
      <button type="button" onClick={onBack} className="inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"><ChevronLeft size={16} />{backLabel}</button>
      <span className={`${total > 1 ? 'hidden sm:block' : 'hidden'} text-xs text-slate-500`}>Bước <b className="text-slate-800">{ix + 1}</b> / {total}</span>
      <button type="button" disabled={busy} onClick={onNext} className={`inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-6 text-sm font-semibold text-white shadow-sm disabled:opacity-70 ${final ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-blue-600 hover:bg-blue-700'}`}>
        {busy ? <Loader2 size={16} className="animate-spin" /> : final ? <Check size={16} /> : null}{nextLabel}{!final && !busy && <ChevronRight size={16} />}</button></div></div>);
}

export interface InstRow { percent: string; condition: string }
const SEG = ['bg-blue-500', 'bg-emerald-500', 'bg-amber-500', 'bg-violet-500', 'bg-rose-500', 'bg-cyan-500'];
/** Bảng nhập các đợt thanh toán + thanh phân bổ màu. Dùng chung cho mẫu cố định và mẫu tùy chỉnh. */
export function PaymentEditor({ title, installments, schedule, max, onSet, onAdd, onDel }: { title: string; installments: InstRow[]; schedule: { percent: number; amount: number }[]; max: number; onSet: (i: number, p: Partial<InstRow>) => void; onAdd: () => void; onDel: (i: number) => void }) {
  const single = installments.length === 1, vnd = (n: number) => n.toLocaleString('vi-VN');
  return (<div className="space-y-3 md:col-span-2">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><span className="text-sm font-semibold text-slate-800">{title}</span>
      <p className="text-xs text-slate-500">{single ? 'Thanh toán 1 lần 100%. Bấm “Thêm đợt” để chia nhiều đợt.' : 'Đợt cuối tự lấy phần còn lại để tổng luôn đạt 100%.'}</p></div>
      <button type="button" disabled={installments.length >= max} onClick={onAdd} className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-blue-200 bg-blue-50 px-3 text-sm font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-40"><Plus size={15} />Thêm đợt</button></div>
    {!single && <div className="flex h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden>{schedule.map((r, i) => <div key={i} className={SEG[i % SEG.length]} style={{ width: `${Math.max(0, Math.min(100, r.percent))}%` }} />)}</div>}
    <div className="space-y-2">{installments.map((r, i) => { const last = i === installments.length - 1, row = schedule[i];
      return (<div key={i} className="rounded-xl border border-slate-200 bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="mb-2 flex items-center justify-between gap-2"><span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700"><span className={`h-2.5 w-2.5 rounded-full ${single ? 'bg-blue-500' : SEG[i % SEG.length]}`} />{single ? 'Thanh toán 1 lần' : `Đợt ${i + 1}`}</span>
          <span className="flex items-center gap-2"><span className="rounded-full bg-slate-50 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-slate-700">{row ? `${vnd(row.amount)} đ` : '—'}</span>
            {!single && <button type="button" onClick={() => onDel(i)} className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label={`Xoá đợt ${i + 1}`}><Trash2 size={15} /></button>}</span></div>
        <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-2">
          <div className="relative"><input className="h-10 w-full min-w-0 rounded-lg border border-slate-300 bg-white pl-3 pr-8 text-sm shadow-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50 disabled:text-slate-500" type="number" inputMode="decimal" min={0} max={100} step="0.1" aria-label={`Tỷ lệ % đợt ${i + 1}`} disabled={last} value={last ? String(row?.percent ?? '') : r.percent} onChange={e => onSet(i, { percent: e.target.value })} />
            <span className="pointer-events-none absolute right-3 top-2.5 text-sm text-slate-400">%</span></div>
          <input className="h-10 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm shadow-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" maxLength={300} placeholder="Thời điểm thanh toán" aria-label={`Thời điểm thanh toán đợt ${i + 1}`} value={r.condition} onChange={e => onSet(i, { condition: e.target.value })} /></div></div>); })}</div></div>);
}

/** Khung tóm tắt bên phải (từ màn hình lớn): giá trị hợp đồng và các thông tin chính cập nhật theo lúc nhập. */
export function SideSummary({ rows, total, schedule }: { rows: [string, string][]; total: number; schedule: { percent: number; amount: number }[] }) {
  const vnd = (n: number) => n.toLocaleString('vi-VN');
  return (<aside className="hidden lg:block"><div className="sticky top-20 space-y-3">
    <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 p-5 text-white shadow-lg shadow-blue-600/20">
      <p className="text-xs font-medium text-blue-100">Tổng giá trị hợp đồng</p><p className="mt-1 text-2xl font-bold tabular-nums">{vnd(total)} <span className="text-base font-semibold text-blue-100">đ</span></p>
      {schedule.length > 1 && <ul className="mt-3 space-y-1 border-t border-white/20 pt-3 text-xs text-blue-50">{schedule.map((r, i) => <li key={i} className="flex justify-between gap-2"><span>Đợt {i + 1} ({r.percent}%)</span><span className="tabular-nums">{vnd(r.amount)} đ</span></li>)}</ul>}</div>
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"><h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Tóm tắt</h3>
      <dl className="space-y-2.5 text-sm">{rows.map(([k, v]) => <div key={k}><dt className="text-[11px] text-slate-400">{k}</dt><dd className={`break-words font-medium ${v ? 'text-slate-800' : 'text-slate-300'}`}>{v || 'Chưa nhập'}</dd></div>)}</dl></div></div></aside>);
}

/** Ô thông tin trong bước xem lại. */
export const Tile = ({ k, children, wide }: { k: string; children: ReactNode; wide?: boolean }) => <div className={`rounded-xl bg-slate-50 p-3 ${wide ? 'md:col-span-2' : ''}`}><dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{k}</dt><dd className="mt-0.5 break-words text-sm font-medium text-slate-800">{children}</dd></div>;
