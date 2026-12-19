'use client';
import { useState } from 'react';
import { Check, Eraser, PaintBucket } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { CELL_COLORS, TABLE_ACCENTS, TABLE_STYLES, type TableLook } from './TableStyle';

/** Mẫu bảng thu nhỏ — dùng đúng CSS `.doc-body` nên xem trước giống kết quả thật. */
function Preview({ look }: { look: TableLook }) {
  return (<div className="doc-body pointer-events-none !p-0 text-[10px] leading-tight">
    <table data-tstyle={look.tstyle} data-taccent={look.taccent} data-banded={look.banded ? 'true' : undefined} data-firstcol={look.firstcol ? 'true' : undefined} style={{ margin: 0 }}>
      <tbody><tr><th>Tên</th><th>SL</th><th>Giá</th></tr><tr><td>Gói A</td><td>2</td><td>1.200</td></tr><tr><td>Gói B</td><td>5</td><td>3.400</td></tr><tr><td>Gói C</td><td>1</td><td>900</td></tr></tbody></table></div>);
}

export default function TableDialog({ initial, canShade, onClose, onApply, onShade }: { initial: TableLook; canShade: boolean; onClose: () => void; onApply: (l: TableLook) => void; onShade: (c: string | null) => void }) {
  const [look, setLook] = useState<TableLook>(initial), set = (p: Partial<TableLook>) => setLook(l => ({ ...l, ...p }));
  return (<Modal title="Thiết kế bảng" onClose={onClose} wide>
    <div className="space-y-5">
      <section><h3 className="mb-2 text-sm font-semibold text-slate-800">Mẫu bảng</h3>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">{TABLE_STYLES.map(([k, label]) => { const on = look.tstyle === k; return (
          <button key={k} type="button" aria-pressed={on} onClick={() => set({ tstyle: k })} className={`relative rounded-xl border-2 bg-white p-2 text-left transition ${on ? 'border-blue-500 ring-2 ring-blue-100' : 'border-slate-200 hover:border-blue-300'}`}>
            <Preview look={{ ...look, tstyle: k }} /><span className="mt-1.5 block text-xs font-medium text-slate-700">{label}</span>
            {on && <span className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-blue-600 text-white"><Check size={12} strokeWidth={3} /></span>}</button>); })}</div></section>
      <section className="grid gap-4 sm:grid-cols-2">
        <div><h3 className="mb-2 text-sm font-semibold text-slate-800">Màu nhấn</h3><div className="flex flex-wrap gap-2">{TABLE_ACCENTS.map(([k, label, hex]) => (
          <button key={k} type="button" title={label} aria-label={label} aria-pressed={look.taccent === k} onClick={() => set({ taccent: k })} style={{ background: hex }}
            className={`grid h-8 w-8 place-items-center rounded-full text-white ring-offset-2 transition ${look.taccent === k ? 'ring-2 ring-slate-800' : 'hover:scale-110'}`}>{look.taccent === k && <Check size={14} strokeWidth={3} />}</button>))}</div></div>
        <div><h3 className="mb-2 text-sm font-semibold text-slate-800">Tùy chọn</h3><div className="space-y-1.5 text-sm text-slate-700">
          <label className="flex items-center gap-2"><input type="checkbox" checked={look.banded} onChange={e => set({ banded: e.target.checked })} className="h-4 w-4 rounded border-slate-300" />Hàng xen kẽ (sọc màu)</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={look.firstcol} onChange={e => set({ firstcol: e.target.checked })} className="h-4 w-4 rounded border-slate-300" />Cột đầu tiên nổi bật</label></div></div></section>
      <section><h3 className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-slate-800"><PaintBucket size={15} />Tô màu nền ô</h3>
        <p className="mb-2 text-xs text-slate-500">{canShade ? 'Áp dụng ngay cho ô đang chọn (kéo chuột qua nhiều ô để chọn nhiều ô).' : 'Hãy đặt con trỏ vào một ô trước khi tô màu.'}</p>
        <div className="flex flex-wrap items-center gap-2">{CELL_COLORS.map(c => <button key={c} type="button" disabled={!canShade} aria-label={`Tô màu ${c}`} onClick={() => onShade(c)} style={{ background: c }} className="h-8 w-8 rounded-lg border border-slate-300 transition hover:scale-110 disabled:opacity-40" />)}
          <button type="button" disabled={!canShade} onClick={() => onShade(null)} className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 px-2 text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-40"><Eraser size={13} />Bỏ màu</button></div></section>
      <div className="flex justify-end gap-2 border-t border-slate-100 pt-3"><button type="button" onClick={onClose} className="h-10 rounded-lg border border-slate-200 px-4 text-sm text-slate-700 hover:bg-slate-50">Đóng</button>
        <button type="button" onClick={() => { onApply(look); onClose(); }} className="h-10 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-700">Áp dụng kiểu bảng</button></div>
    </div></Modal>);
}
