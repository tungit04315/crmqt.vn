'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Check, Loader2, Lock, Plus, Save, X } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { notify, promptDialog } from '@/components/ui/notify';
import { newRequestId, inp, L } from '@/components/ui/form';
import { parseDocInput, type CategoryDto, type DocDetailDto, type DocStatus } from '@/lib/training-core';

const RichEditor = dynamic(() => import('./RichEditor'), { ssr: false, loading: () => <div className="grid h-72 place-items-center rounded-xl border border-slate-200 bg-white text-sm text-slate-500">Đang tải trình soạn thảo…</div> });
interface Meta { categories: CategoryDto[]; can: { manageCategory: boolean; lock: boolean } }
const msg = (e: unknown) => (e instanceof ApiError ? e.message : 'Có lỗi xảy ra. Vui lòng thử lại.');

/** Soạn mới / sửa tài liệu đào tạo. Kiểm tra dữ liệu bằng chính parseDocInput của máy chủ; lỗi hiện popup tự tắt sau 3 giây. */
export default function DocForm({ mode }: { mode: 'create' | 'edit' }) {
  const { id } = useParams<{ id: string }>(), router = useRouter(), rid = useRef(newRequestId());
  const [meta, setMeta] = useState<Meta | null>(null), [doc, setDoc] = useState<DocDetailDto | null>(null), [fatal, setFatal] = useState('');
  const [title, setTitle] = useState(''), [summary, setSummary] = useState(''), [categoryId, setCategoryId] = useState(''), [tags, setTags] = useState<string[]>([]), [tagIn, setTagIn] = useState(''), [locked, setLocked] = useState(false), [html, setHtml] = useState('');
  const [busy, setBusy] = useState<DocStatus | null>(null), [dirty, setDirty] = useState(false), [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    Promise.all([api<Meta>('/api/training/categories'), mode === 'edit' ? api<DocDetailDto>(`/api/training/docs/${id}`) : Promise.resolve(null)]).then(([m, d]) => {
      if (!live) return; setMeta(m);
      if (d) { if (!d.can.edit) { setFatal(d.locked ? 'Tài liệu này đã bị khóa — chỉ Quản trị viên hoặc Giám đốc được chỉnh sửa.' : 'Bạn không có quyền sửa tài liệu này.'); return; } setDoc(d); setTitle(d.title); setSummary(d.summary); setCategoryId(d.categoryId); setTags(d.tags); setLocked(d.locked); setHtml(d.html); }
      else setCategoryId(m.categories[0]?.id ?? '');
      setReady(true);
    }).catch(e => { if (live) setFatal(msg(e)); });
    return () => { live = false; };
  }, [mode, id]);
  useEffect(() => { if (!dirty) return; const f = (e: BeforeUnloadEvent) => { e.preventDefault(); }; window.addEventListener('beforeunload', f); return () => window.removeEventListener('beforeunload', f); }, [dirty]);
  const touch = <T,>(set: (v: T) => void) => (v: T) => { set(v); setDirty(true); };
  const addTag = (raw: string) => { const t = raw.trim().replace(/^#/, ''); if (t && !tags.some(x => x.toLowerCase() === t.toLowerCase())) touch(setTags)([...tags, t]); setTagIn(''); };
  async function addCategory() {
    const name = await promptDialog({ title: 'Thêm danh mục', placeholder: 'Tên danh mục', required: true }); if (!name) return;
    try { const r = await api<{ id: string }>('/api/training/categories', { method: 'POST', json: { name } }); setMeta(await api<Meta>('/api/training/categories')); setCategoryId(r.id); setDirty(true); notify.success('Đã thêm danh mục.'); } catch (e) { notify.error(msg(e)); }
  }
  const payload = useMemo(() => ({ title, summary, categoryId, tags, locked, html }), [title, summary, categoryId, tags, locked, html]);
  async function save(status: DocStatus) {
    if (busy) return; const chk = parseDocInput({ ...payload, status }); if (!chk.ok) { notify.warning(chk.error, 'Vui lòng kiểm tra lại', 3000); return; }
    setBusy(status);
    try {
      const body = { ...payload, status };
      if (mode === 'edit') { await api(`/api/training/docs/${id}`, { method: 'PATCH', json: { ...body, version: doc!.version } }); setDirty(false); notify.success(status === 'published' ? 'Đã lưu và xuất bản tài liệu.' : 'Đã lưu bản nháp.'); router.push(`/training/${id}`); }
      else { const r = await api<{ id: string }>('/api/training/docs', { method: 'POST', json: { ...body, requestId: rid.current } }); setDirty(false); notify.success(status === 'published' ? 'Đã xuất bản tài liệu.' : 'Đã lưu bản nháp.'); router.push(`/training/${r.id}`); }
    } catch (e) { notify.error(msg(e), 'Không lưu được tài liệu'); setBusy(null); }
  }
  if (fatal) return <div className="space-y-2"><p role="alert" className="text-sm text-red-600">{fatal}</p><Link href={mode === 'edit' ? `/training/${id}` : '/training'} className="text-sm text-blue-600 underline">Quay lại</Link></div>;
  if (!ready || !meta) return <p className="text-sm text-slate-500">Đang tải…</p>;
  const published = doc?.status === 'published';
  return (<div className="flex min-h-[calc(100dvh-5.5rem)] flex-col space-y-4">
    <div><Link href={mode === 'edit' ? `/training/${id}` : '/training'} className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-blue-600"><ArrowLeft size={15} />{mode === 'edit' ? 'Quay lại tài liệu' : 'Tài liệu đào tạo'}</Link>
      <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">{mode === 'edit' ? 'Sửa tài liệu' : 'Soạn tài liệu mới'}</h1></div>
    <div className="flex-1 space-y-4">
      <section className="grid gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:grid-cols-2">
        <L t="Tiêu đề *" wide><input className={inp} maxLength={200} value={title} onChange={e => touch(setTitle)(e.target.value)} placeholder="Ví dụ: Kịch bản gọi điện lần đầu cho khách thiết kế website" /></L>
        <L t="Danh mục *"><div className="flex gap-2"><select className={inp} value={categoryId} onChange={e => touch(setCategoryId)(e.target.value)}>{meta.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <button type="button" onClick={() => void addCategory()} title="Thêm danh mục mới" aria-label="Thêm danh mục mới" className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-slate-200 text-blue-600 hover:bg-blue-50"><Plus size={16} /></button></div></L>
        <L t="Thẻ (nhấn Enter để thêm)" hint="Dùng để lọc và tìm nhanh, tối đa 10 thẻ.">
          <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2 py-1 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100">
            {tags.map(t => <span key={t} className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">#{t}<button type="button" aria-label={`Bỏ thẻ ${t}`} onClick={() => touch(setTags)(tags.filter(x => x !== t))}><X size={12} /></button></span>)}
            <input value={tagIn} maxLength={30} onChange={e => setTagIn(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTag(tagIn); } else if (e.key === 'Backspace' && !tagIn && tags.length) touch(setTags)(tags.slice(0, -1)); }} onBlur={() => tagIn && addTag(tagIn)} placeholder={tags.length ? '' : 'gọi điện, báo giá…'} className="h-7 min-w-[6rem] flex-1 bg-transparent text-sm outline-none" /></div></L>
        <L t="Mô tả ngắn" wide hint="Hiện ở danh sách tài liệu (tối đa 500 ký tự)."><textarea className="min-h-[64px] w-full rounded-lg border border-slate-300 bg-white p-3 text-sm shadow-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" maxLength={500} value={summary} onChange={e => touch(setSummary)(e.target.value)} /></L>
        {meta.can.lock && <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3 md:col-span-2"><input type="checkbox" className="mt-1 h-4 w-4 accent-amber-600" checked={locked} onChange={e => touch(setLocked)(e.target.checked)} />
          <span className="text-sm"><b className="inline-flex items-center gap-1 text-amber-800"><Lock size={13} />Khóa — tài liệu chính thức</b><span className="block text-xs text-amber-700">Chỉ Quản trị viên và Giám đốc được chỉnh sửa hoặc xóa. Các vai trò khác chỉ xem.</span></span></label>}
      </section>
      <RichEditor initialHtml={html} onChange={v => { setHtml(v); setDirty(true); }} />
    </div>
    <div className="sticky bottom-0 z-10 -mx-3 -mb-3 mt-auto border-t border-slate-200 bg-white/90 px-3 py-3 backdrop-blur sm:-mx-4 sm:-mb-4 sm:px-4"><div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
      <button type="button" onClick={() => router.back()} className="inline-flex h-11 shrink-0 items-center whitespace-nowrap rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">Hủy</button>
      <div className="flex gap-2">
        <button type="button" disabled={!!busy} onClick={() => void save('draft')} className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60">{busy === 'draft' ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}{published ? 'Chuyển về nháp' : 'Lưu nháp'}</button>
        <button type="button" disabled={!!busy} onClick={() => void save('published')} className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60">{busy === 'published' ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}{published ? 'Lưu & giữ xuất bản' : 'Xuất bản'}</button></div></div></div>
  </div>);
}
