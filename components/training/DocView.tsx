'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Clipboard, Lock, Pencil, Printer, Trash2 } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { confirmDialog, notify } from '@/components/ui/notify';
import type { DocDetailDto } from '@/lib/training-core';

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '');
interface Heading { id: string; text: string; level: number }

export default function DocView() {
  const { id } = useParams<{ id: string }>(), router = useRouter(), body = useRef<HTMLDivElement>(null);
  const [d, setD] = useState<DocDetailDto | null>(null), [err, setErr] = useState(''), [toc, setToc] = useState<Heading[]>([]);
  useEffect(() => { let live = true; api<DocDetailDto>(`/api/training/docs/${id}`).then(r => { if (live) setD(r); }).catch(e => { if (live) setErr(e instanceof ApiError ? e.message : 'Không tải được tài liệu.'); }); return () => { live = false; }; }, [id]);
  useEffect(() => { // mục lục tự sinh từ các tiêu đề trong nội dung
    const el = body.current; if (!el || !d) return;
    const hs = Array.from(el.querySelectorAll('h1,h2,h3')).map((h, i) => { h.id = `muc-${i + 1}`; return { id: h.id, text: h.textContent ?? '', level: Number(h.tagName[1]) }; }).filter(h => h.text.trim());
    setToc(hs);
  }, [d]);
  async function remove() {
    if (!d || !(await confirmDialog({ title: 'Xóa tài liệu', message: `Xóa tài liệu “${d.title}”? Thao tác này không hoàn tác được.`, danger: true, confirmText: 'Xóa' }))) return;
    try { await api(`/api/training/docs/${id}`, { method: 'DELETE' }); notify.success('Đã xóa tài liệu.'); router.push('/training'); } catch (e) { notify.error(e instanceof ApiError ? e.message : 'Không xóa được.'); }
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
        {d.locked && <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600"><Lock size={11} />Tài liệu chính thức</span>}</div>
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">{d.title}</h1>
      {d.summary && <p className="text-slate-600">{d.summary}</p>}
      {!!d.tags.length && <div className="flex flex-wrap gap-1.5">{d.tags.map(t => <span key={t} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-600">#{t}</span>)}</div>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3"><p className="text-xs text-slate-500">Soạn bởi <b className="text-slate-700">{d.authorName}</b> · Cập nhật {fmt(d.updatedAt)} bởi {d.updatedByName}</p>
        <div className="flex flex-wrap gap-2 print:hidden">
          <button type="button" onClick={() => void copy()} className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 hover:bg-slate-50"><Clipboard size={15} />Sao chép</button>
          <button type="button" onClick={() => window.print()} className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 hover:bg-slate-50"><Printer size={15} />In</button>
          {d.can.edit && <Link href={`/training/${d.id}/edit`} className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-600 px-3 text-sm font-medium text-white hover:bg-blue-700"><Pencil size={15} />Sửa</Link>}
          {d.can.remove && <button type="button" onClick={() => void remove()} className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-red-200 px-3 text-sm font-medium text-red-600 hover:bg-red-50"><Trash2 size={15} />Xóa</button>}</div></div>
      {d.locked && !d.can.edit && <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800"><Lock size={14} className="mt-0.5 shrink-0" />Đây là tài liệu chính thức do Quản trị viên hoặc Giám đốc phát hành. Bạn chỉ có quyền xem.</p>}
    </header>
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_15rem]">
      <article className="doc-print min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-7"><div ref={body} className="doc-body" dangerouslySetInnerHTML={{ __html: d.html }} /></article>
      {toc.length > 1 && <aside className="hidden lg:block print:hidden"><nav aria-label="Mục lục" className="sticky top-20 rounded-2xl border border-slate-200/80 bg-white p-4"><h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Mục lục</h2>
        <ul className="space-y-1.5 text-sm">{toc.map(h => <li key={h.id} style={{ paddingLeft: `${(h.level - 1) * 12}px` }}><a href={`#${h.id}`} className="block truncate text-slate-600 hover:text-blue-600">{h.text}</a></li>)}</ul></nav></aside>}
    </div></div>);
}
