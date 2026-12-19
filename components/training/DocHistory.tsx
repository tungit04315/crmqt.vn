'use client';
import { useEffect, useState } from 'react';
import { History, RotateCcw } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { api, ApiError } from '@/lib/api';
import { confirmDialog, notify } from '@/components/ui/notify';
import type { DocStatus, HistoryItemDto } from '@/lib/training-core';

interface Ver { version: number; title: string; summary: string; html: string; status: DocStatus; savedByName: string; savedAt: string | null }
const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '');
const msg = (e: unknown) => (e instanceof ApiError ? e.message : 'Có lỗi xảy ra. Vui lòng thử lại.');

/** Lịch sử chỉnh sửa: danh sách phiên bản cũ, xem trước nội dung và khôi phục (tạo phiên bản mới, không mất lịch sử). */
export default function DocHistory({ id, canRestore, onClose, onRestored }: { id: string; canRestore: boolean; onClose: () => void; onRestored: () => void }) {
  const [list, setList] = useState<{ items: HistoryItemDto[]; current: number } | null>(null), [err, setErr] = useState(''), [sel, setSel] = useState<number | null>(null), [ver, setVer] = useState<Ver | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => { let live = true; api<{ items: HistoryItemDto[]; current: number }>(`/api/training/docs/${id}/history`).then(r => { if (live) { setList(r); if (r.items[0]) setSel(r.items[0].version); } }).catch(e => { if (live) setErr(msg(e)); }); return () => { live = false; }; }, [id]);
  useEffect(() => { if (sel === null) return; let live = true; api<Ver>(`/api/training/docs/${id}/history/${sel}`).then(r => { if (live) setVer(r); }).catch(e => { if (live) setErr(msg(e)); }); return () => { live = false; }; }, [id, sel]);
  async function restore() {
    if (!list || !ver || busy) return;
    if (!(await confirmDialog({ title: 'Khôi phục phiên bản', message: `Khôi phục nội dung của phiên bản ${ver.version}? Hệ thống tạo một phiên bản mới mang nội dung cũ, các phiên bản khác vẫn được giữ.`, confirmText: 'Khôi phục' }))) return;
    setBusy(true);
    try { await api(`/api/training/docs/${id}/history/${ver.version}/restore`, { method: 'POST', json: { version: list.current } }); notify.success(`Đã khôi phục nội dung phiên bản ${ver.version}.`); onRestored(); }
    catch (e) { notify.error(msg(e), 'Không khôi phục được'); setBusy(false); }
  }
  return (<Modal title="Lịch sử chỉnh sửa" onClose={onClose} wide>
    {err && <p role="alert" className="mb-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{err}</p>}
    {!list && !err && <p className="p-6 text-center text-sm text-slate-500">Đang tải…</p>}
    {list && list.items.length === 0 && <div className="p-8 text-center"><History size={30} className="mx-auto text-slate-300" /><p className="mt-2 text-sm text-slate-600">Tài liệu chưa được chỉnh sửa lần nào nên chưa có phiên bản cũ.</p></div>}
    {list && list.items.length > 0 && <div className="grid gap-4 md:grid-cols-[14rem_minmax(0,1fr)]">
      <ul className="max-h-[60vh] space-y-1 overflow-y-auto pr-1" aria-label="Các phiên bản">
        <li className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800"><b>Phiên bản {list.current}</b> · hiện tại</li>
        {list.items.map(i => <li key={i.version}><button type="button" onClick={() => { setVer(null); setSel(i.version); }} aria-current={sel === i.version} className={`w-full rounded-lg border px-3 py-2 text-left text-xs ${sel === i.version ? 'border-blue-500 bg-blue-50' : 'border-slate-200 bg-white hover:bg-slate-50'}`}>
          <b className="block text-slate-800">Phiên bản {i.version}</b><span className="block truncate text-slate-600">{i.title}</span><span className="text-slate-400">{i.savedByName} · {fmt(i.savedAt)}</span></button></li>)}</ul>
      <div className="min-w-0 space-y-3">{!ver ? <p className="p-6 text-center text-sm text-slate-500">Đang tải phiên bản…</p> : <>
        <div className="flex flex-wrap items-center justify-between gap-2"><div className="min-w-0"><h3 className="truncate text-base font-semibold text-slate-900">{ver.title}</h3><p className="text-xs text-slate-500">Phiên bản {ver.version} · {ver.savedByName} · {fmt(ver.savedAt)}</p></div>
          {canRestore && <button type="button" disabled={busy} onClick={() => void restore()} className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-600 px-3 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"><RotateCcw size={15} />Khôi phục bản này</button>}</div>
        <div className="max-h-[52vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-4"><div className="doc-body" dangerouslySetInnerHTML={{ __html: ver.html }} /></div></>}</div></div>}
  </Modal>);
}
