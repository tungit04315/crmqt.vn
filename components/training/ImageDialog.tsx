'use client';
import { useEffect, useRef, useState } from 'react';
import { AlignCenter, AlignLeft, AlignRight, Check, Image as ImageIcon, ImagePlus, Images, Link2, Lock, Trash2, Type, Unlock, UploadCloud, WrapText } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { api } from '@/lib/api';
import { compressImage, IMG_MAX_INPUT } from '@/lib/image-webp';
import { uploadToLibrary } from '@/lib/training-images-client';
import { NO_FOLDER, type FolderDto, type ImageDto, type LibraryDto } from '@/lib/training-images-core';
import ImageLibrary from './ImageLibrary';
import { safeImgSrc } from '@/lib/training-sanitize';
import type { ImgAlign } from './ImageX';

export interface ImageAttrs { src: string; alt: string; width: number | null; height: number | null; align: ImgAlign; caption: string }
interface Picked { id: number; file: File; url: string }
interface Done { id: number; name: string; from: number; to: number; type: 'image/webp' | 'image/jpeg'; src: string; w: number; h: number; saved: boolean }
const kb = (n: number) => (n >= 1048576 ? `${(n / 1048576).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(n / 1024)).toLocaleString('vi-VN')} KB`);
const ALIGNS: { k: ImgAlign; label: string; icon: typeof AlignLeft }[] = [{ k: 'none', label: 'Mặc định', icon: ImageIcon }, { k: 'left', label: 'Trái, chữ bao quanh', icon: AlignLeft }, { k: 'center', label: 'Giữa', icon: AlignCenter }, { k: 'right', label: 'Phải, chữ bao quanh', icon: AlignRight }];
const posInt = (v: string) => { const n = parseInt(v, 10); return Number.isFinite(n) && n > 0 ? Math.min(n, 5000) : null; };
let seq = 0;

function natural(src: string): Promise<{ w: number; h: number } | null> {
  return new Promise(res => { const im = new window.Image(); im.onload = () => res({ w: im.naturalWidth, h: im.naturalHeight }); im.onerror = () => res(null); im.src = src; });
}

/** Hộp thoại ảnh: tải lên (tự nén WebP, hiệu ứng 3D) hoặc dán đường dẫn; chỉnh kích thước, căn lề, mô tả, chú thích. Có chế độ sửa ảnh đã chèn. */
export default function ImageDialog({ edit, onClose, onInsert, onUpdate }: { edit?: ImageAttrs; onClose: () => void; onInsert: (imgs: ImageAttrs[]) => void; onUpdate?: (a: ImageAttrs) => void }) {
  const [tab, setTab] = useState<'library' | 'upload' | 'url'>('upload'), [libSel, setLibSel] = useState<ImageDto | null>(null), [folders, setFolders] = useState<FolderDto[]>([]), [upFolder, setUpFolder] = useState<string>(NO_FOLDER), [fallback, setFallback] = useState(false), [picked, setPicked] = useState<Picked[]>([]), [url, setUrl] = useState(''), [urlErr, setUrlErr] = useState('');
  const [alt, setAlt] = useState(edit?.alt ?? ''), [w, setW] = useState(edit?.width ? String(edit.width) : ''), [h, setH] = useState(edit?.height ? String(edit.height) : ''), [lock, setLock] = useState(true);
  const [align, setAlign] = useState<ImgAlign>(edit?.align ?? 'none'), [caption, setCaption] = useState(edit?.caption ?? '');
  const [ratio, setRatio] = useState<number | null>(null), [phase, setPhase] = useState<'pick' | 'work' | 'done'>('pick'), [prog, setProg] = useState({ i: 0, n: 0 }), [done, setDone] = useState<Done[]>([]), [errs, setErrs] = useState<string[]>([]), [drag, setDrag] = useState(false), [checking, setChecking] = useState(false);
  const input = useRef<HTMLInputElement>(null), alive = useRef(true), urls = useRef<string[]>([]), multi = !edit && tab === 'upload' && picked.length > 1;
  useEffect(() => { alive.current = true; return () => { alive.current = false; urls.current.forEach(u => URL.revokeObjectURL(u)); }; }, []);
  useEffect(() => { if (edit) void natural(edit.src).then(n => { if (n && alive.current) setRatio(n.w / n.h); }); }, [edit]);
  useEffect(() => { if (libSel) { setRatio(libSel.width / libSel.height); setW(''); setH(''); } }, [libSel]);
  useEffect(() => { if (edit || tab !== 'upload') return; let live = true; api<LibraryDto>('/api/training/images?folder=root').then(r => { if (live) setFolders(r.folders); }).catch(() => undefined); return () => { live = false; }; }, [edit, tab]);
  const first = picked[0]?.url;
  useEffect(() => { if (!first) return; void natural(first).then(n => { if (n && alive.current) setRatio(n.w / n.h); }); }, [first]);

  function add(list: FileList | File[] | null) {
    if (!list) return; const bad: string[] = [], ok: Picked[] = [];
    for (const f of Array.from(list)) {
      if (!f.type.startsWith('image/') || f.type === 'image/svg+xml') { bad.push(`“${f.name}” không phải ảnh PNG, JPG, WebP hoặc GIF.`); continue; }
      if (f.size > IMG_MAX_INPUT) { bad.push(`“${f.name}” quá lớn (tối đa 15 MB).`); continue; }
      const u = URL.createObjectURL(f); urls.current.push(u); ok.push({ id: ++seq, file: f, url: u });
    }
    setErrs(bad); setPicked(p => [...p, ...ok].slice(0, 10));
  }
  useEffect(() => { // dán ảnh từ clipboard
    if (phase !== 'pick' || edit || tab !== 'upload') return; const hd = (e: ClipboardEvent) => { const fs = Array.from(e.clipboardData?.files ?? []).filter(f => f.type.startsWith('image/')); if (fs.length) { e.preventDefault(); add(fs); } };
    window.addEventListener('paste', hd); return () => window.removeEventListener('paste', hd);
  }, [phase, edit, tab]);

  function onW(v: string) { setW(v); const n = posInt(v); if (lock && ratio && !multi) setH(n ? String(Math.round(n / ratio)) : ''); }
  function onH(v: string) { setH(v); const n = posInt(v); if (lock && ratio) setW(n ? String(Math.round(n * ratio)) : ''); }
  const props = (name: string): Pick<ImageAttrs, 'alt' | 'align' | 'caption'> => ({ alt: (multi || !alt.trim() ? name : alt).slice(0, 300), align, caption: caption.trim().slice(0, 300) });
  const width = posInt(w), height = multi ? null : posInt(h);

  async function run() {
    if (edit) { onUpdate?.({ ...edit, alt: alt.trim().slice(0, 300), width, height, align, caption: caption.trim().slice(0, 300) }); onClose(); return; }
    if (tab === 'library') { if (!libSel) return; onInsert([{ src: libSel.src, ...props(libSel.name), width, height }]); onClose(); return; }
    if (tab === 'url') {
      const clean = safeImgSrc(url.trim()); if (!clean || !/^https?:\/\//i.test(clean)) { setUrlErr('Hãy nhập đường dẫn ảnh bắt đầu bằng https://'); return; }
      setChecking(true); const n = await natural(clean); if (!alive.current) return; setChecking(false);
      if (!n) { setUrlErr('Không tải được ảnh từ đường dẫn này. Kiểm tra lại đường dẫn hoặc tải ảnh lên trực tiếp.'); return; }
      onInsert([{ src: clean, ...props('Hình ảnh'), width, height }]); onClose(); return;
    }
    if (!picked.length) return; const out: Done[] = [], bad: string[] = []; setPhase('work'); setProg({ i: 0, n: picked.length });
    for (const [i, p] of picked.entries()) {
      if (!alive.current) return; setProg({ i: i + 1, n: picked.length });
      try {
        const nm = p.file.name.replace(/\.[^.]+$/, '');
        try { const u = await uploadToLibrary(p.file, upFolder === NO_FOLDER ? null : upFolder, nm); out.push({ id: p.id, name: p.file.name, from: p.file.size, to: u.compressed.bytes, type: u.compressed.type, src: u.src, w: u.compressed.width, h: u.compressed.height, saved: true }); }
        catch { const r = await compressImage(p.file); setFallback(true); out.push({ id: p.id, name: p.file.name, from: p.file.size, to: r.bytes, type: r.type, src: r.dataUrl, w: r.width, h: r.height, saved: false }); } // không lưu được vào thư viện → nhúng thẳng vào bài
      }
      catch (e) { bad.push(`“${p.file.name}”: ${e instanceof Error ? e.message : 'không xử lý được.'}`); }
    }
    if (!alive.current) return;
    if (!out.length) { setErrs(bad); setPhase('pick'); return; }
    await new Promise(r => setTimeout(r, 500)); if (!alive.current) return;
    setErrs(bad); setDone(out);
    onInsert(out.map(d => ({ src: d.src, ...props(d.name.replace(/\.[^.]+$/, '')), width, height: out.length > 1 ? null : height })));
    setPhase('done');
  }
  const saved = done.length ? Math.max(0, Math.round((1 - done.reduce((s, d) => s + d.to, 0) / done.reduce((s, d) => s + d.from, 0)) * 100)) : 0;
  const prevSrc = edit?.src ?? (tab === 'library' ? libSel?.thumb : tab === 'upload' ? first : /^https?:\/\//i.test(url.trim()) ? url.trim() : undefined);
  const can = edit ? true : tab === 'library' ? !!libSel : tab === 'upload' ? picked.length > 0 : url.trim().length > 0;
  const lab = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500', fld = 'h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50 disabled:text-slate-400';

  return (<Modal title={edit ? 'Thuộc tính ảnh' : 'Chèn ảnh'} onClose={() => { if (phase !== 'work') onClose(); }} wide>
    {phase === 'work' && <div role="status" aria-live="polite" className="grid place-items-center py-14"><div className="flex flex-col items-center"><div className="ld3-stage" aria-hidden="true"><div className="ld3-cube">{[0, 1, 2, 3, 4, 5].map(i => <div key={i} className="ld3-face" />)}</div></div><div className="ld3-shadow" aria-hidden="true" />
      <p className="mt-4 text-sm font-semibold text-slate-700">Đang chuyển ảnh sang WebP<span className="ld3-dots inline-block w-4 text-left" aria-hidden="true" /></p><p className="mt-1 text-xs text-slate-500">Ảnh {prog.i} / {prog.n}</p>
      <div className="mt-3 h-1.5 w-56 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-500 transition-[width] duration-300" style={{ width: `${prog.n ? Math.round((prog.i / prog.n) * 100) : 0}%` }} /></div></div></div>}
    {phase === 'done' && <div className="space-y-4"><div className="flex flex-col items-center py-2 text-center"><span className="imgok-pop grid h-14 w-14 place-items-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-500/30"><Check size={30} strokeWidth={3} /></span>
      <h3 className="mt-3 text-base font-bold text-slate-900">{fallback ? 'Đã chuyển sang WebP và chèn vào bài' : 'Đã lưu vào thư viện và chèn vào bài'}</h3><p className="text-sm text-slate-500">{done.length} ảnh · dung lượng giảm khoảng <b className="text-emerald-600">{saved}%</b></p></div>
      <ul className="space-y-2">{done.map(d => <li key={d.id} className="flex items-center gap-3 rounded-xl border border-emerald-100 bg-emerald-50/50 p-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}<img src={d.src} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-slate-800">{d.name}</p>
          <p className="text-xs text-slate-600">{kb(d.from)} → <b className="text-emerald-700">{kb(d.to)}</b> · {d.type === 'image/webp' ? 'WebP' : 'JPEG'} · {d.w}×{d.h}</p></div><Check size={16} className="shrink-0 text-emerald-600" /></li>)}</ul>
      {fallback && <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">Một số ảnh chưa lưu được vào thư viện (lỗi mạng hoặc máy chủ) nên được nhúng trực tiếp vào bài.</p>}
      {errs.map(m => <p key={m} role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">{m}</p>)}
      <div className="flex justify-end"><button type="button" autoFocus onClick={onClose} className="h-10 rounded-lg bg-blue-600 px-6 text-sm font-semibold text-white hover:bg-blue-700">Hoàn tất</button></div></div>}
    {phase === 'pick' && <div className="grid gap-5 md:grid-cols-[1.45fr_1fr]">
      <div className="space-y-3">
        {!edit && <div role="tablist" className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">{([['library', 'Thư viện', Images], ['upload', 'Tải ảnh lên', UploadCloud], ['url', 'Đường dẫn', Link2]] as const).map(([k, label, Icon]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setErrs([]); setUrlErr(''); }}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium ${tab === k ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-800'}`}><Icon size={15} />{label}</button>)}</div>}
        {!edit && tab === 'library' && <ImageLibrary selected={libSel} onSelect={setLibSel} onUploadHere={f => { setUpFolder(f ?? NO_FOLDER); setTab('upload'); }} />}
        {!edit && tab === 'upload' && <>
          <div role="button" tabIndex={0} onClick={() => input.current?.click()} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.current?.click(); } }}
            onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={e => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
            className={`grid cursor-pointer place-items-center rounded-2xl border-2 border-dashed px-4 py-8 text-center transition-colors ${drag ? 'border-blue-500 bg-blue-50' : 'border-slate-300 bg-slate-50 hover:border-blue-400 hover:bg-blue-50/50'}`}>
            <div><span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-blue-100 text-blue-600"><UploadCloud size={24} /></span><p className="mt-3 text-sm font-semibold text-slate-800">Kéo ảnh vào đây, bấm để chọn hoặc dán (Ctrl+V)</p><p className="mt-1 text-xs text-slate-500">PNG, JPG, WebP, GIF · tối đa 10 ảnh, mỗi ảnh ≤ 15 MB</p></div></div>
          <input ref={input} type="file" accept="image/*" multiple hidden onChange={e => { add(e.target.files); e.target.value = ''; }} />
          {picked.length > 0 && <ul className="grid gap-2 sm:grid-cols-2">{picked.map(p => <li key={p.id} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}<img src={p.url} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-slate-800">{p.file.name}</p><p className="text-xs text-slate-500">{kb(p.file.size)}</p></div>
            <button type="button" aria-label={`Bỏ ${p.file.name}`} onClick={() => setPicked(l => l.filter(x => x.id !== p.id))} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={15} /></button></li>)}</ul>}
          <label className="flex items-center gap-2 text-xs font-medium text-slate-600">Lưu vào thư mục<select value={upFolder} onChange={e => setUpFolder(e.target.value)} className="h-9 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 text-sm"><option value={NO_FOLDER}>Gốc (chưa phân loại)</option>{folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
          <p className="text-xs text-slate-500">Ảnh tự chuyển sang <b>WebP</b> và thu nhỏ (cạnh dài tối đa 1600px, khoảng 250 KB) để bài nhẹ, tải nhanh, và được lưu vào <b>thư viện</b> để dùng lại.</p></>}
        {!edit && tab === 'url' && <div><label className={lab} htmlFor="img-url">Đường dẫn ảnh</label><input id="img-url" autoFocus value={url} onChange={e => { setUrl(e.target.value); setUrlErr(''); }} placeholder="https://…/anh.jpg" className={fld} />
          <p className="mt-2 text-xs text-slate-500">Ảnh được lấy từ trang gốc, không nén. Nếu trang gốc xóa ảnh, bài viết sẽ mất ảnh đó; nên tải ảnh lên trực tiếp khi có thể.</p></div>}
        {(edit || tab === 'url') && <div className="grid min-h-40 place-items-center overflow-hidden rounded-2xl border border-slate-200 bg-[repeating-conic-gradient(#f1f5f9_0%_25%,#fff_0%_50%)] bg-[length:16px_16px] p-3">
          {prevSrc ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={prevSrc} alt="" className="max-h-56 max-w-full rounded-lg object-contain" onError={() => undefined} /> : <span className="text-xs text-slate-400">Xem trước ảnh</span>}</div>}
        {urlErr && <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">{urlErr}</p>}
        {errs.map(m => <p key={m} role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">{m}</p>)}
      </div>
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
        <h3 className="text-sm font-bold text-slate-800">Thuộc tính hiển thị</h3>
        {tab === 'library' && !edit && <div className="grid h-24 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-white">{libSel ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={libSel.thumb} alt="" className="max-h-full max-w-full object-contain" /> : <span className="px-3 text-center text-xs text-slate-400">Chọn một ảnh trong thư viện</span>}</div>}
        <div><label className={`${lab} flex items-center gap-1`} htmlFor="img-alt"><Type size={12} />Mô tả ảnh (alt)</label><input id="img-alt" value={multi ? '' : alt} disabled={multi} onChange={e => setAlt(e.target.value)} placeholder={multi ? 'Mỗi ảnh dùng tên tệp' : 'Mô tả ngắn nội dung ảnh'} maxLength={300} className={fld} /></div>
        <div><span className={lab}>Kích thước (px)</span><div className="flex items-center gap-2">
          <input aria-label="Chiều rộng" inputMode="numeric" value={w} onChange={e => onW(e.target.value.replace(/\D/g, ''))} placeholder="Rộng" className={fld} />
          <button type="button" aria-pressed={lock} title={lock ? 'Đang khóa tỉ lệ' : 'Đã mở khóa tỉ lệ'} onClick={() => setLock(l => !l)} className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg border ${lock ? 'border-blue-300 bg-blue-50 text-blue-600' : 'border-slate-300 bg-white text-slate-500'}`}>{lock ? <Lock size={16} /> : <Unlock size={16} />}</button>
          <input aria-label="Chiều cao" inputMode="numeric" value={multi ? '' : h} disabled={multi} onChange={e => onH(e.target.value.replace(/\D/g, ''))} placeholder="Cao" className={fld} /></div>
          <p className="mt-1 text-xs text-slate-500">Để trống để dùng kích thước gốc (tự co theo khung bài).{multi ? ' Chiều cao tự tính theo từng ảnh.' : ''}</p></div>
        <div><span className={lab}>Căn lề</span><div role="radiogroup" aria-label="Căn lề ảnh" className="grid grid-cols-4 gap-1.5">{ALIGNS.map(({ k, label, icon: Icon }) => <button key={k} type="button" role="radio" aria-checked={align === k} title={label} aria-label={label} onClick={() => setAlign(k)}
          className={`grid h-10 place-items-center rounded-lg border text-slate-600 ${align === k ? 'border-blue-500 bg-blue-50 text-blue-700 ring-2 ring-blue-100' : 'border-slate-300 bg-white hover:border-blue-300'}`}><Icon size={17} /></button>)}</div>
          {(align === 'left' || align === 'right') && <p className="mt-1 flex items-center gap-1 text-xs text-slate-500"><WrapText size={12} />Chữ trong bài sẽ chạy bao quanh ảnh.</p>}</div>
        <div><label className={lab} htmlFor="img-cap">Chú thích dưới ảnh</label><input id="img-cap" value={caption} onChange={e => setCaption(e.target.value)} placeholder="Không bắt buộc" maxLength={300} className={fld} /></div>
      </div>
      <div className="flex justify-end gap-2 md:col-span-2"><button type="button" onClick={onClose} className="h-10 rounded-lg border border-slate-200 px-4 text-sm text-slate-700 hover:bg-slate-50">Hủy</button>
        <button type="button" disabled={!can || checking} onClick={() => void run()} className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-40"><ImagePlus size={16} />{edit ? 'Cập nhật ảnh' : tab === 'library' ? 'Chèn ảnh đã chọn' : tab === 'url' ? (checking ? 'Đang kiểm tra…' : 'Chèn ảnh') : `Nén & chèn${picked.length ? ` (${picked.length} ảnh)` : ''}`}</button></div>
    </div>}
  </Modal>);
}
