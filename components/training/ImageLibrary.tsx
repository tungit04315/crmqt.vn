'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Folder, FolderOpen, FolderPlus, ImageOff, Loader2, Pencil, Search, Trash2, FolderInput, Images } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { confirmDialog, notify, promptDialog } from '@/components/ui/notify';
import { NO_FOLDER, type FolderDto, type ImageDto, type LibraryDto } from '@/lib/training-images-core';

const kb = (n: number) => (n >= 1048576 ? `${(n / 1048576).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(n / 1024)).toLocaleString('vi-VN')} KB`);
const msg = (e: unknown) => (e instanceof ApiError ? e.message : 'Có lỗi xảy ra. Vui lòng thử lại.');
interface Node { f: FolderDto; depth: number }
function flatten(all: FolderDto[]): Node[] {
  const out: Node[] = [], walk = (parent: string | null, depth: number) => { for (const f of all.filter(x => x.parentId === parent)) { out.push({ f, depth }); walk(f.id, depth + 1); } }; walk(null, 0); return out;
}

/** Thư viện ảnh: cây thư mục + lưới ảnh thu nhỏ; đổi tên, chuyển thư mục, xóa. Chọn một ảnh để chèn. */
export default function ImageLibrary({ selected, onSelect, onUploadHere }: { selected: ImageDto | null; onSelect: (i: ImageDto | null) => void; onUploadHere: (folderId: string | null) => void }) {
  const [folder, setFolder] = useState<string>(NO_FOLDER), [q, setQ] = useState(''), [dq, setDq] = useState(''), [data, setData] = useState<LibraryDto | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [tick, setTick] = useState(0);
  useEffect(() => { const t = setTimeout(() => setDq(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => {
    let live = true; const p = new URLSearchParams(); if (dq) p.set('q', dq); else p.set('folder', folder);
    api<LibraryDto>(`/api/training/images?${p}`).then(r => { if (live) { setData(r); setErr(''); } }).catch(e => { if (live) setErr(msg(e)); });
    return () => { live = false; };
  }, [folder, dq, tick]);
  const reload = useCallback(() => setTick(t => t + 1), []);
  const nodes = useMemo(() => flatten(data?.folders ?? []), [data]), cur = data?.folders.find(f => f.id === folder) ?? null;
  async function run(fn: () => Promise<unknown>, ok?: string) { setBusy(true); try { await fn(); if (ok) notify.success(ok, undefined, 2500); reload(); } catch (e) { notify.error(msg(e), 'Không thực hiện được'); } finally { setBusy(false); } }

  const newFolder = async () => { const name = await promptDialog({ title: 'Thư mục mới', message: cur ? `Tạo trong “${cur.name}”.` : 'Tạo ở cấp gốc.', placeholder: 'Tên thư mục', required: true }); if (name) await run(() => api('/api/training/image-folders', { method: 'POST', json: { name, parentId: cur?.id ?? null } }), 'Đã tạo thư mục.'); };
  const renameFolder = async () => { if (!cur) return; const name = await promptDialog({ title: 'Đổi tên thư mục', initial: cur.name, required: true }); if (name && name !== cur.name) await run(() => api(`/api/training/image-folders/${cur.id}`, { method: 'PATCH', json: { name } }), 'Đã đổi tên thư mục.'); };
  const delFolder = async () => { if (!cur) return; if (await confirmDialog({ title: 'Xóa thư mục', message: `Xóa thư mục “${cur.name}”? Chỉ xóa được khi thư mục trống.`, danger: true, confirmText: 'Xóa' })) { await run(() => api(`/api/training/image-folders/${cur.id}`, { method: 'DELETE' }), 'Đã xóa thư mục.'); setFolder(NO_FOLDER); } };
  const renameImg = async (i: ImageDto) => { const name = await promptDialog({ title: 'Đổi tên ảnh', initial: i.name, required: true }); if (name && name !== i.name) { await run(() => api(`/api/training/images/${i.id}`, { method: 'PATCH', json: { name } }), 'Đã đổi tên ảnh.'); if (selected?.id === i.id) onSelect({ ...i, name }); } };
  const moveImg = (i: ImageDto, to: string) => { if (to === (i.folderId ?? NO_FOLDER)) return; void run(() => api(`/api/training/images/${i.id}`, { method: 'PATCH', json: { folderId: to } }), 'Đã chuyển ảnh.').then(() => { if (selected?.id === i.id) onSelect(null); }); };
  const delImg = async (i: ImageDto) => {
    if (!(await confirmDialog({ title: 'Xóa ảnh', message: `Xóa ảnh “${i.name}”? Không thể khôi phục.`, danger: true, confirmText: 'Xóa' }))) return;
    setBusy(true);
    try {
      try { await api(`/api/training/images/${i.id}`, { method: 'DELETE' }); }
      catch (e) { if (e instanceof ApiError && e.code === 'in-use') { if (!(await confirmDialog({ title: 'Ảnh đang được dùng', message: e.message, danger: true, confirmText: 'Vẫn xóa' }))) return; await api(`/api/training/images/${i.id}?force=1`, { method: 'DELETE' }); } else throw e; }
      notify.success('Đã xóa ảnh.', undefined, 2500); if (selected?.id === i.id) onSelect(null); reload();
    } catch (e) { notify.error(msg(e), 'Không xóa được'); } finally { setBusy(false); }
  };

  const ib = 'inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40';
  const rowCls = (on: boolean) => `flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-sm ${on ? 'bg-blue-50 font-semibold text-blue-700' : 'text-slate-700 hover:bg-slate-100'}`;
  return (<div className="space-y-2.5">
    <div className="flex flex-wrap items-center gap-1.5">
      <div className="relative min-w-36 flex-1"><Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Tìm ảnh theo tên…" aria-label="Tìm ảnh" className="h-8 w-full rounded-lg border border-slate-300 pl-8 pr-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" /></div>
      <button type="button" className={ib} onClick={() => onUploadHere(cur?.id ?? null)}>Tải ảnh lên</button>
      <button type="button" className={ib} disabled={busy} onClick={() => void newFolder()}><FolderPlus size={14} />Thư mục mới</button>
      {cur && !dq && <><button type="button" className={ib} disabled={busy || !cur.can.rename} onClick={() => void renameFolder()} title="Đổi tên thư mục"><Pencil size={13} /></button><button type="button" className={ib} disabled={busy || !cur.can.remove} onClick={() => void delFolder()} title="Xóa thư mục"><Trash2 size={13} /></button></>}
    </div>
    <div className="grid gap-2.5 sm:grid-cols-[11rem_1fr]">
      <nav aria-label="Thư mục ảnh" className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 sm:max-h-72">
        <button type="button" className={rowCls(folder === NO_FOLDER && !dq)} onClick={() => { setQ(''); setFolder(NO_FOLDER); }}><Images size={15} className="shrink-0" />Gốc (chưa phân loại)</button>
        {nodes.map(({ f, depth }) => <button key={f.id} type="button" className={rowCls(folder === f.id && !dq)} style={{ paddingLeft: 8 + depth * 14 }} onClick={() => { setQ(''); setFolder(f.id); }}>
          {folder === f.id && !dq ? <FolderOpen size={15} className="shrink-0 text-blue-500" /> : <Folder size={15} className="shrink-0 text-blue-400" />}<span className="min-w-0 flex-1 truncate">{f.name}</span><span className="text-[11px] text-slate-400">{f.count}</span></button>)}
      </nav>
      <div className="min-h-40 rounded-xl border border-slate-200 bg-slate-50/60 p-2">
        {err ? <p role="alert" className="p-3 text-sm text-red-600">{err}</p> : !data ? <div className="grid h-40 place-items-center text-sm text-slate-500"><Loader2 size={18} className="animate-spin" /></div>
          : data.images.length === 0 ? <div className="grid h-40 place-items-center text-center text-sm text-slate-500"><div><ImageOff size={26} className="mx-auto mb-2 text-slate-300" />{dq ? 'Không có ảnh nào khớp.' : 'Thư mục này chưa có ảnh.'}<br /><button type="button" className="mt-1 font-medium text-blue-600 hover:underline" onClick={() => onUploadHere(cur?.id ?? null)}>Tải ảnh lên</button></div></div>
          : <ul className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">{data.images.map(i => { const on = selected?.id === i.id; return (<li key={i.id}>
            <button type="button" aria-pressed={on} onClick={() => onSelect(on ? null : i)} title={i.name} className={`relative block w-full overflow-hidden rounded-xl border-2 bg-white text-left transition ${on ? 'border-blue-500 ring-2 ring-blue-100' : 'border-transparent hover:border-blue-300'}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}<img src={i.thumb} alt="" className="h-20 w-full bg-[repeating-conic-gradient(#f1f5f9_0%_25%,#fff_0%_50%)] bg-[length:12px_12px] object-contain" />
              <span className="block truncate px-2 pt-1 text-xs font-medium text-slate-800">{i.name}</span><span className="block px-2 pb-1.5 text-[11px] text-slate-500">{kb(i.bytes)} · {i.width}×{i.height}</span>
              {on && <span className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-blue-600 text-white"><Check size={12} strokeWidth={3} /></span>}</button></li>); })}</ul>}
        {data?.more && <p className="mt-2 text-center text-xs text-slate-500">Chỉ hiện {data.images.length} ảnh mới nhất — hãy dùng ô tìm kiếm để thu hẹp.</p>}
      </div>
    </div>
    {selected && <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-blue-100 bg-blue-50/60 p-2"><span className="min-w-0 flex-1 truncate text-xs text-slate-700">Đã chọn: <b>{selected.name}</b></span>
      <button type="button" className={ib} disabled={busy || !selected.can.rename} onClick={() => void renameImg(selected)}><Pencil size={13} />Đổi tên</button>
      <label className={`${ib} gap-1`}><FolderInput size={13} /><span className="sr-only">Chuyển đến thư mục</span><select aria-label="Chuyển ảnh đến thư mục" disabled={busy || !selected.can.rename} value="" onChange={e => { if (e.target.value) moveImg(selected, e.target.value); }} className="max-w-32 bg-transparent text-xs outline-none">
        <option value="">Chuyển đến…</option><option value={NO_FOLDER}>Gốc (chưa phân loại)</option>{nodes.map(({ f, depth }) => <option key={f.id} value={f.id}>{'\u2003'.repeat(depth)}{f.name}</option>)}</select></label>
      <button type="button" className={`${ib} !text-red-600 hover:!bg-red-50`} disabled={busy || !selected.can.remove} onClick={() => void delImg(selected)}><Trash2 size={13} />Xóa</button></div>}
  </div>);
}
