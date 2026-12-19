'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Clipboard, Eye, History, Lock, Pencil, Pin, PinOff, Printer, Trash2 } from 'lucide-react';
import DocHistory from './DocHistory';
import { api, ApiError } from '@/lib/api';
import { confirmDialog, notify } from '@/components/ui/notify';
import type { DocDetailDto, ReaderDto } from '@/lib/training-core';

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '');
interface Heading { id: string; text: string; level: number }

export default function DocView() {
  const { id } = useParams<{ id: string }>(), router = useRouter(), body = useRef<HTMLDivElement>(null);
  const [d, setD] = useState<DocDetailDto | null>(null), [err, setErr] = useState(''), [toc, setToc] = useState<Heading[]>([]), [hist, setHist] = useState(false), [ver, setVer] = useState(0);
  const [rd, setRd] = useState<{ readers: ReaderDto[]; pending: { uid: string; name: string }[]; version: number } | null>(null), [showRd, setShowRd] = useState(false);
  useEffect(() => { let live = true; api<DocDetailDto>(`/api/training/docs/${id}`).then(r => { if (live) { setD(r); if (r.status === 'published') void api(`/api/training/docs/${id}/read`, { method: 'POST' }).catch(() => undefined); } }).catch(e => { if (live) setErr(e instanceof ApiError ? e.message : 'Không tải được tài liệu.'); }); return () => { live = false; }; }, [id, ver]);
  useEffect(() => { if (!showRd || !d?.can.readers) return; let live = true; api<NonNullable<typeof rd>>(`/api/training/docs/${id}/readers`).then(r => { if (live) setRd(r); }).catch(() => { if (live) setRd(null); }); return () => { live = false; }; }, [showRd, id, d?.can.readers, d?.version]);
  useEffect(() => { // mục lục tự sinh từ các tiêu đề trong nội dung
    const el = body.current; if (!el || !d) return;
    const hs = Array.from(el.querySelectorAll('h1,h2,h3')).map((h, i) => { h.id = `muc-${i + 1}`; return { id: h.id, text: h.textContent ?? '', level: Number(h.tagName[1]) }; }).filter(h => h.text.trim());
    setToc(hs);
  }, [d]);
  async function remove() {
    if (!d || !(await confirmDialog({ title: 'Xóa tài liệu', message: `Xóa tài liệu “${d.title}”? Thao tác này không hoàn tác được.`, danger: true, confirmText: 'Xóa' }))) return;
    try { await api(`/api/training/docs/${id}`, { method: 'DELETE' }); notify.success('Đã xóa tài liệu.'); router.push('/training'); } catch (e) { notify.error(e instanceof ApiError ? e.message : 'Không xóa được.'); }
  }
  async function togglePin() {
    if (!d) return; try { await api(`/api/training/docs/${id}/pin`, { method: 'POST', json: { pinned: !d.pinned } }); setD({ ...d, pinned: !d.pinned }); notify.success(d.pinned ? 'Đã bỏ ghim tài liệu.' : 'Đã ghim tài liệu lên đầu danh sách.'); } catch (e) { notify.error(e instanceof ApiError ? e.message : 'Không ghim được.'); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(body.current?.innerText ?? ''); notify.success('Đã sao chép nội dung tài liệu.'); } catch { notify.warning('Trình duyệt không cho sao chép tự động. Hãy bôi đen nội dung rồi nhấn Ctrl+C.', 'Chưa sao chép được', 4000); }
  }
  if (err) return <div className="space-y-2"><p role="alert" className="text-sm text-red-600">{err}</p><Link href="/training" className="text-sm text-blue-600 underline">Quay lại danh sách</Link></div>;
  if (!d) return <p className="text-sm text-slate-500">Đang tải…</p>;
  return (<div className="space-y-4 print:space-y-2">
    <Link href="/training" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-blue-600 print:hidden"><ArrowLeft size={15} />Tài liệu đào tạo</Link>
    <header className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex flex-wrap items-center gap-1.5"><span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">{d.categoryName}</span>
        {d.status === 'draft' && <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-700">Bản nháp</span>}
        {d.pinned && <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700"><Pin size={11} />Đã ghim</span>}
        {d.locked && <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600"><Lock size={11} />Tài liệu chính thức</span>}</div>
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">{d.title}</h1>
      {d.summary && <p className="text-slate-600">{d.summary}</p>}
      {!!d.tags.length && <div className="flex flex-wrap gap-1.5">{d.tags.map(t => <span key={t} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-600">#{t}</span>)}</div>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3"><p className="text-xs text-slate-500">Soạn bởi <b className="text-slate-700">{d.authorName}</b> · Cập nhật {fmt(d.updatedAt)} bởi {d.updatedByName}</p>
        <div className="flex flex-wrap gap-2 print:hidden">
          {d.can.pin && <button type="button" onClick={() => void togglePin()} className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 hover:bg-slate-50">{d.pinned ? <PinOff size={15} /> : <Pin size={15} />}{d.pinned ? 'Bỏ ghim' : 'Ghim'}</button>}
          <button type="button" onClick={() => setHist(true)} className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 hover:bg-slate-50"><History size={15} />Lịch sử{d.version > 1 ? ` (${d.version})` : ''}</button>
          <button type="button" onClick={() => void copy()} className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 hover:bg-slate-50"><Clipboard size={15} />Sao chép</button>
          <button type="button" onClick={() => window.print()} className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 hover:bg-slate-50"><Printer size={15} />In</button>
          {d.can.edit && <Link href={`/training/${d.id}/edit`} className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-600 px-3 text-sm font-medium text-white hover:bg-blue-700"><Pencil size={15} />Sửa</Link>}
          {d.can.remove && <button type="button" onClick={() => void remove()} className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-red-200 px-3 text-sm font-medium text-red-600 hover:bg-red-50"><Trash2 size={15} />Xóa</button>}</div></div>
      {d.locked && !d.can.edit && <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800"><Lock size={14} className="mt-0.5 shrink-0" />Đây là tài liệu chính thức do Quản trị viên hoặc Giám đốc phát hành. Bạn chỉ có quyền xem.</p>}
    </header>
    {d.can.readers && <section className="rounded-2xl border border-slate-200/80 bg-white p-4 print:hidden"><button type="button" onClick={() => setShowRd(v => !v)} aria-expanded={showRd} className="flex w-full items-center justify-between gap-2 text-left text-sm font-semibold text-slate-800"><span className="inline-flex items-center gap-2"><Eye size={16} className="text-blue-600" />Ai đã đọc tài liệu này</span><span className="text-xs font-normal text-blue-600">{showRd ? 'Thu gọn' : 'Xem'}</span></button>
      {showRd && (!rd ? <p className="mt-3 text-sm text-slate-500">Đang tải…</p> : <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div><h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700">Đã đọc ({rd.readers.length})</h3>{rd.readers.length === 0 ? <p className="text-sm text-slate-400">Chưa ai đọc.</p> : <ul className="space-y-1 text-sm">{rd.readers.map(r => <li key={r.uid} className="flex items-center justify-between gap-2"><span className="truncate text-slate-700">{r.name}</span><span className={`shrink-0 text-xs ${r.current ? 'text-slate-400' : 'text-amber-600'}`}>{r.current ? new Date(r.readAt ?? '').toLocaleDateString('vi-VN') : `bản cũ (v${r.version})`}</span></li>)}</ul>}</div>
        <div><h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-amber-700">Chưa đọc bản hiện tại ({rd.pending.length})</h3>{rd.pending.length === 0 ? <p className="text-sm text-slate-400">Mọi người đã đọc.</p> : <ul className="space-y-1 text-sm">{rd.pending.map(p => <li key={p.uid} className="truncate text-slate-700">{p.name}</li>)}</ul>}</div></div>)}</section>}
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_15rem]">
      <article className="doc-print min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-7"><div ref={body} className="doc-body" dangerouslySetInnerHTML={{ __html: d.html }} /></article>
      {toc.length > 1 && <aside className="hidden lg:block print:hidden"><nav aria-label="Mục lục" className="sticky top-20 rounded-2xl border border-slate-200/80 bg-white p-4"><h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Mục lục</h2>
        <ul className="space-y-1.5 text-sm">{toc.map(h => <li key={h.id} style={{ paddingLeft: `${(h.level - 1) * 12}px` }}><a href={`#${h.id}`} className="block truncate text-slate-600 hover:text-blue-600">{h.text}</a></li>)}</ul></nav></aside>}
    </div>
    {hist && <DocHistory id={id} canRestore={d.can.edit} onClose={() => setHist(false)} onRestored={() => { setHist(false); setRd(null); setVer(v => v + 1); }} />}</div>);
}
