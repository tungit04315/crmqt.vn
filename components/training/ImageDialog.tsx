'use client';
import { useEffect, useRef, useState } from 'react';
import { Check, ImagePlus, Trash2, UploadCloud, X } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { compressImage, IMG_MAX_INPUT } from '@/lib/image-webp';

export interface ImageResult { dataUrl: string; alt: string }
interface Picked { id: number; file: File; url: string }
interface Done { id: number; name: string; from: number; to: number; type: 'image/webp' | 'image/jpeg'; dataUrl: string; w: number; h: number }
const kb = (n: number) => (n >= 1048576 ? `${(n / 1048576).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(n / 1024)).toLocaleString('vi-VN')} KB`);
let seq = 0;

/** Hộp thoại chèn ảnh: chọn / kéo thả / dán ảnh → hiệu ứng 3D khi nén sang WebP → báo kết quả → chèn vào bài. */
export default function ImageDialog({ onClose, onInsert }: { onClose: () => void; onInsert: (imgs: ImageResult[]) => void }) {
  const [picked, setPicked] = useState<Picked[]>([]), [phase, setPhase] = useState<'pick' | 'work' | 'done'>('pick'), [prog, setProg] = useState({ i: 0, n: 0 }), [done, setDone] = useState<Done[]>([]), [errs, setErrs] = useState<string[]>([]), [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null), alive = useRef(true), urls = useRef<string[]>([]);
  useEffect(() => { alive.current = true; return () => { alive.current = false; urls.current.forEach(u => URL.revokeObjectURL(u)); }; }, []);
  function add(list: FileList | File[] | null) {
    if (!list) return; const bad: string[] = [], ok: Picked[] = [];
    for (const f of Array.from(list)) {
      if (!f.type.startsWith('image/') || f.type === 'image/svg+xml') { bad.push(`“${f.name}” không phải ảnh PNG, JPG, WebP hoặc GIF.`); continue; }
      if (f.size > IMG_MAX_INPUT) { bad.push(`“${f.name}” quá lớn (tối đa 15 MB).`); continue; }
      const url = URL.createObjectURL(f); urls.current.push(url); ok.push({ id: ++seq, file: f, url });
    }
    setErrs(bad); setPicked(p => [...p, ...ok].slice(0, 10));
  }
  useEffect(() => { // dán ảnh từ clipboard khi hộp thoại đang mở
    if (phase !== 'pick') return; const h = (e: ClipboardEvent) => { const fs = Array.from(e.clipboardData?.files ?? []).filter(f => f.type.startsWith('image/')); if (fs.length) { e.preventDefault(); add(fs); } };
    window.addEventListener('paste', h); return () => window.removeEventListener('paste', h);
  }, [phase]);
  async function run() {
    if (!picked.length) return; const out: Done[] = [], bad: string[] = []; setPhase('work'); setProg({ i: 0, n: picked.length });
    for (const [i, p] of picked.entries()) {
      if (!alive.current) return; setProg({ i: i + 1, n: picked.length });
      try { const r = await compressImage(p.file); out.push({ id: p.id, name: p.file.name, from: p.file.size, to: r.bytes, type: r.type, dataUrl: r.dataUrl, w: r.width, h: r.height }); }
      catch (e) { bad.push(`“${p.file.name}”: ${e instanceof Error ? e.message : 'không xử lý được.'}`); }
    }
    if (!alive.current) return;
    if (!out.length) { setErrs(bad); setPhase('pick'); return; }
    await new Promise(r => setTimeout(r, 500)); // giữ hiệu ứng đủ lâu để thấy được, kể cả khi ảnh nhỏ nén rất nhanh
    if (!alive.current) return;
    setErrs(bad); setDone(out); setPhase('done'); onInsert(out.map(d => ({ dataUrl: d.dataUrl, alt: d.name.replace(/\.[^.]+$/, '') })));
  }
  const saved = done.length ? Math.max(0, Math.round((1 - done.reduce((s, d) => s + d.to, 0) / done.reduce((s, d) => s + d.from, 0)) * 100)) : 0;
  return (<Modal title="Chèn ảnh" onClose={onClose}>
    {phase === 'pick' && <div className="space-y-4">
      <div role="button" tabIndex={0} onClick={() => input.current?.click()} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.current?.click(); } }}
        onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={e => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
        className={`grid cursor-pointer place-items-center rounded-2xl border-2 border-dashed px-4 py-9 text-center transition-colors ${drag ? 'border-blue-500 bg-blue-50' : 'border-slate-300 bg-slate-50 hover:border-blue-400 hover:bg-blue-50/50'}`}>
        <div><span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-blue-100 text-blue-600"><UploadCloud size={24} /></span>
          <p className="mt-3 text-sm font-semibold text-slate-800">Kéo ảnh vào đây, bấm để chọn hoặc dán (Ctrl+V)</p><p className="mt-1 text-xs text-slate-500">PNG, JPG, WebP, GIF · tối đa 10 ảnh, mỗi ảnh ≤ 15 MB</p></div></div>
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={e => { add(e.target.files); e.target.value = ''; }} />
      {errs.map(m => <p key={m} role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">{m}</p>)}
      {picked.length > 0 && <ul className="grid gap-2 sm:grid-cols-2">{picked.map(p => <li key={p.id} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}<img src={p.url} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-slate-800">{p.file.name}</p><p className="text-xs text-slate-500">{kb(p.file.size)}</p></div>
        <button type="button" aria-label={`Bỏ ${p.file.name}`} onClick={() => setPicked(l => l.filter(x => x.id !== p.id))} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={15} /></button></li>)}</ul>}
      <p className="text-xs text-slate-500">Ảnh tự động chuyển sang <b>WebP</b> và thu nhỏ (cạnh dài tối đa 1600px, mục tiêu khoảng 250 KB) để bài viết nhẹ, tải nhanh.</p>
      <div className="flex justify-end gap-2"><button type="button" onClick={onClose} className="h-10 rounded-lg border border-slate-200 px-4 text-sm text-slate-700 hover:bg-slate-50">Hủy</button>
        <button type="button" disabled={!picked.length} onClick={() => void run()} className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-40"><ImagePlus size={16} />Nén &amp; chèn{picked.length ? ` (${picked.length} ảnh)` : ''}</button></div></div>}
    {phase === 'work' && <div role="status" aria-live="polite" className="grid place-items-center py-10"><div className="flex flex-col items-center"><div className="ld3-stage" aria-hidden="true"><div className="ld3-cube">{[0, 1, 2, 3, 4, 5].map(i => <div key={i} className="ld3-face" />)}</div></div><div className="ld3-shadow" aria-hidden="true" />
      <p className="mt-4 text-sm font-semibold text-slate-700">Đang chuyển ảnh sang WebP<span className="ld3-dots inline-block w-4 text-left" aria-hidden="true" /></p><p className="mt-1 text-xs text-slate-500">Ảnh {prog.i} / {prog.n}</p>
      <div className="mt-3 h-1.5 w-56 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-500 transition-[width] duration-300" style={{ width: `${prog.n ? Math.round((prog.i / prog.n) * 100) : 0}%` }} /></div></div></div>}
    {phase === 'done' && <div className="space-y-4"><div className="flex flex-col items-center py-2 text-center"><span className="imgok-pop grid h-14 w-14 place-items-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-500/30"><Check size={30} strokeWidth={3} /></span>
      <h3 className="mt-3 text-base font-bold text-slate-900">Đã chuyển sang WebP và chèn vào bài</h3><p className="text-sm text-slate-500">{done.length} ảnh · dung lượng giảm khoảng <b className="text-emerald-600">{saved}%</b></p></div>
      <ul className="space-y-2">{done.map(d => <li key={d.id} className="flex items-center gap-3 rounded-xl border border-emerald-100 bg-emerald-50/50 p-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}<img src={d.dataUrl} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-slate-800">{d.name}</p>
          <p className="text-xs text-slate-600">{kb(d.from)} → <b className="text-emerald-700">{kb(d.to)}</b> · {d.type === 'image/webp' ? 'WebP' : 'JPEG'} · {d.w}×{d.h}</p></div><Check size={16} className="shrink-0 text-emerald-600" /></li>)}</ul>
      {errs.map(m => <p key={m} role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">{m}</p>)}
      <div className="flex justify-end"><button type="button" autoFocus onClick={onClose} className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-6 text-sm font-semibold text-white hover:bg-blue-700"><X size={16} className="hidden" />Hoàn tất</button></div></div>}
  </Modal>);
}
