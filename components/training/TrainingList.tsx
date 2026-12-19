'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { BellDot, FileText, GraduationCap, Lock, Pencil, Pin, Plus, Search, Trash2, UserRound, X } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { confirmDialog, notify, promptDialog } from '@/components/ui/notify';
import type { CategoryDto, DocListDto } from '@/lib/training-core';

interface Data { items: DocListDto[]; categories: CategoryDto[]; tags: string[]; total: number; can: { manageCategory: boolean; lock: boolean } }
const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('vi-VN') : '');
const msg = (e: unknown) => (e instanceof ApiError ? e.message : 'Có lỗi xảy ra. Vui lòng thử lại.');
const TONES = ['bg-blue-50 text-blue-700', 'bg-emerald-50 text-emerald-700', 'bg-amber-50 text-amber-700', 'bg-violet-50 text-violet-700', 'bg-rose-50 text-rose-700', 'bg-cyan-50 text-cyan-700'];

export default function TrainingList() {
  const [d, setD] = useState<Data | null>(null), [err, setErr] = useState(''), [cat, setCat] = useState(''), [q, setQ] = useState(''), [qd, setQd] = useState(''), [tag, setTag] = useState(''), [mine, setMine] = useState(false), [unread, setUnread] = useState(false), [ver, setVer] = useState(0);
  useEffect(() => { const t = setTimeout(() => setQd(q), 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => {
    let live = true; const p = new URLSearchParams(); if (cat) p.set('cat', cat); if (qd.trim()) p.set('q', qd.trim()); if (tag) p.set('tag', tag); if (mine) p.set('mine', '1');
    api<Data>(`/api/training/docs?${p}`).then(r => { if (live) { setD(r); setErr(''); } }).catch(e => { if (live) setErr(msg(e)); });
    return () => { live = false; };
  }, [cat, qd, tag, mine, ver]);
  const reload = useCallback(() => setVer(v => v + 1), []);
  const run = async (fn: () => Promise<unknown>, ok: string) => { try { await fn(); notify.success(ok); reload(); } catch (e) { notify.error(msg(e)); } };
  const addCat = async () => { const name = await promptDialog({ title: 'Thêm danh mục', message: 'Ví dụ: Xử lý từ chối, Câu hỏi thường gặp…', placeholder: 'Tên danh mục', required: true }); if (name) void run(() => api('/api/training/categories', { method: 'POST', json: { name } }), 'Đã thêm danh mục.'); };
  const renameCat = async (c: CategoryDto) => { const name = await promptDialog({ title: 'Đổi tên danh mục', initial: c.name, required: true }); if (name && name !== c.name) void run(() => api(`/api/training/categories/${c.id}`, { method: 'PATCH', json: { name } }), 'Đã đổi tên danh mục.'); };
  const delCat = async (c: CategoryDto) => { if (await confirmDialog({ title: 'Xóa danh mục', message: `Xóa danh mục “${c.name}”? Chỉ xóa được khi danh mục không còn tài liệu.`, danger: true, confirmText: 'Xóa' })) { void run(() => api(`/api/training/categories/${c.id}`, { method: 'DELETE' }), 'Đã xóa danh mục.'); if (cat === c.id) setCat(''); } };
  const unreadCount = d?.items.filter(i => i.read !== 'read').length ?? 0, items = (d?.items ?? []).filter(i => !unread || i.read !== 'read'), filtered = !!(cat || qd.trim() || tag || mine || unread), toneOf = (id: string) => TONES[Math.max(0, d?.categories.findIndex(x => x.id === id) ?? 0) % TONES.length];

  return (<div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/20"><GraduationCap size={22} /></span>
      <div><h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">Tài liệu đào tạo</h1><p className="text-sm text-slate-500">Kịch bản, quy trình và tài liệu sản phẩm, dịch vụ cho cả đội ngũ.</p></div></div>
      <Link href="/training/new" className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"><Plus size={16} />Soạn tài liệu</Link></div>
    {err && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{err}</p>}
    <div className="grid gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <aside className="space-y-2 lg:sticky lg:top-20 lg:self-start">
        <nav aria-label="Danh mục" className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:rounded-2xl lg:border lg:border-slate-200/80 lg:bg-white lg:p-2 lg:shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <button type="button" onClick={() => setCat('')} className={`flex shrink-0 items-center justify-between gap-3 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-medium ${!cat ? 'bg-blue-600 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 lg:bg-transparent lg:ring-0'}`}>Tất cả<span className={`rounded-full px-2 text-xs ${!cat ? 'bg-white/20' : 'bg-slate-100 text-slate-500'}`}>{d?.total ?? 0}</span></button>
          {d?.categories.map(c => (<div key={c.id} className="group relative flex shrink-0 items-center">
            <button type="button" onClick={() => setCat(c.id)} className={`flex flex-1 items-center justify-between gap-3 whitespace-nowrap rounded-xl px-3 py-2 text-left text-sm font-medium ${cat === c.id ? 'bg-blue-600 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 lg:bg-transparent lg:ring-0'}`}>
              <span className="truncate">{c.name}</span><span className={`rounded-full px-2 text-xs ${cat === c.id ? 'bg-white/20' : 'bg-slate-100 text-slate-500'}`}>{c.count}</span></button>
            {d.can.manageCategory && <span className="absolute right-12 hidden items-center gap-0.5 group-hover:flex"><button type="button" aria-label={`Đổi tên ${c.name}`} onClick={() => void renameCat(c)} className="grid h-6 w-6 place-items-center rounded bg-white/90 text-slate-500 shadow-sm hover:text-blue-600"><Pencil size={12} /></button>
              <button type="button" aria-label={`Xóa ${c.name}`} onClick={() => void delCat(c)} className="grid h-6 w-6 place-items-center rounded bg-white/90 text-slate-500 shadow-sm hover:text-red-600"><Trash2 size={12} /></button></span>}</div>))}
          <button type="button" onClick={() => void addCat()} className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-dashed border-blue-300 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50"><Plus size={14} />Thêm danh mục</button></nav>
      </aside>
      <section className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center gap-2"><label className="relative min-w-[12rem] flex-1"><Search size={16} className="pointer-events-none absolute left-3 top-3 text-slate-400" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Tìm theo tiêu đề, nội dung, thẻ… (không cần gõ dấu)" aria-label="Tìm tài liệu"
          className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" /></label>
          <button type="button" aria-pressed={mine} onClick={() => setMine(m => !m)} className={`inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-sm font-medium ${mine ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}><UserRound size={15} />Của tôi</button>
          <button type="button" aria-pressed={unread} onClick={() => setUnread(m => !m)} className={`inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-sm font-medium ${unread ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}><BellDot size={15} />Chưa đọc{unreadCount > 0 && <span className="rounded-full bg-blue-600 px-1.5 text-[11px] font-semibold text-white">{unreadCount}</span>}</button>
          {filtered && <button type="button" onClick={() => { setCat(''); setQ(''); setTag(''); setMine(false); setUnread(false); }} className="inline-flex h-10 items-center gap-1 whitespace-nowrap rounded-xl px-3 text-sm text-slate-500 hover:bg-slate-100"><X size={14} />Xóa lọc</button>}</div>
        {!!d?.tags.length && <div className="flex flex-wrap gap-1.5" aria-label="Lọc theo thẻ">{d.tags.map(t => <button key={t} type="button" onClick={() => setTag(x => (x === t ? '' : t))} className={`rounded-full px-2.5 py-1 text-xs font-medium ${tag === t ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>#{t}</button>)}</div>}
        {!d && !err && <p className="p-8 text-center text-sm text-slate-500">Đang tải…</p>}
        {d && items.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><FileText size={32} className="mx-auto text-slate-300" /><p className="mt-2 text-sm font-medium text-slate-700">{filtered ? 'Không có tài liệu phù hợp bộ lọc.' : 'Chưa có tài liệu nào.'}</p>
          {!filtered && <Link href="/training/new" className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"><Plus size={15} />Soạn tài liệu đầu tiên</Link>}</div>}
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{items.map(i => (<li key={i.id}>
          <Link href={`/training/${i.id}`} className="group flex h-full flex-col gap-2 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md">
            <div className="flex flex-wrap items-center gap-1.5"><span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${toneOf(i.categoryId)}`}>{i.categoryName}</span>
              {i.pinned && <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700"><Pin size={11} />Ghim</span>}
              {i.read === 'unread' && <span className="rounded-full bg-rose-500 px-2 py-0.5 text-xs font-semibold text-white">Mới</span>}
              {i.read === 'updated' && <span className="rounded-full bg-amber-500 px-2 py-0.5 text-xs font-semibold text-white">Đã cập nhật</span>}
              {i.status === 'draft' && <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-700">Bản nháp</span>}
              {i.locked && <span title="Chỉ Quản trị viên/Giám đốc được sửa" className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600"><Lock size={11} />Chính thức</span>}</div>
            <h2 className="line-clamp-2 text-base font-semibold text-slate-900 group-hover:text-blue-700">{i.title}</h2>
            {i.summary && <p className="line-clamp-2 text-sm text-slate-500">{i.summary}</p>}
            {!!i.tags.length && <div className="flex flex-wrap gap-1">{i.tags.slice(0, 4).map(t => <span key={t} className="text-xs text-slate-400">#{t}</span>)}</div>}
            <div className="mt-auto flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs text-slate-400"><span className="truncate">{i.updatedByName}</span><span className="shrink-0">{fmt(i.updatedAt)}</span></div></Link></li>))}</ul>
      </section>
    </div></div>);
}
