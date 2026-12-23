'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, EyeOff, LayoutGrid, Link2, PauseCircle, Pencil, Plus, RefreshCw, Search, SearchX, Settings2, Trash2, ExternalLink, X } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { confirmDialog, notify } from '@/components/ui/notify';
import { CAT_TONE, UTIL_STATUS, UTIL_STATUS_LABEL, foldVi, hostOf, type CategoryDto, type UtilStatus, type UtilityDto } from '@/lib/utilities-core';
import UtilityIcon from './UtilityIcon';
import UtilityForm from './UtilityForm';
import CategoryManager from './CategoryManager';

interface Data { items: UtilityDto[]; categories: CategoryDto[]; can: { manage: boolean } }
const msg = (e: unknown) => (e instanceof ApiError ? e.message : 'Có lỗi xảy ra. Vui lòng thử lại.');
const sel = 'h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';
const PAGE_SIZES = [10, 20, 50];

/** Trang Tiện ích: mọi người xem & mở link; Quản trị viên/Giám đốc có thêm chế độ "Quản lý" (bảng, thêm/sửa/xóa, hàng loạt, danh mục). */
export default function UtilitiesView() {
  const [d, setD] = useState<Data | null>(null), [err, setErr] = useState(''), [ver, setVer] = useState(0), [spin, setSpin] = useState(false);
  const [mode, setMode] = useState<'use' | 'manage'>('use'), [q, setQ] = useState(''), [status, setStatus] = useState<'' | UtilStatus>(''), [cat, setCat] = useState('');
  const [page, setPage] = useState(1), [size, setSize] = useState(10), [picked, setPicked] = useState<Set<string>>(new Set());
  const [form, setForm] = useState<UtilityDto | 'new' | null>(null), [catOpen, setCatOpen] = useState(false);

  useEffect(() => {
    let live = true;
    api<Data>('/api/utilities').then(r => { if (live) { setD(r); setErr(''); setSpin(false); } }).catch(e => { if (live) { setErr(msg(e)); setSpin(false); } });
    return () => { live = false; };
  }, [ver]);
  const reload = useCallback(() => { setSpin(true); setVer(v => v + 1); }, []);
  const manage = !!d?.can.manage, managing = manage && mode === 'manage';

  const all = d?.items ?? [];
  const visible = useMemo(() => {
    const k = foldVi(q.trim());
    return all.filter(i => (managing || i.status !== 'hidden') && (!status || i.status === status) && (!cat || i.categoryId === cat) &&
      (!k || foldVi(`${i.name} ${i.description} ${i.url} ${i.categoryName}`).includes(k)));
  }, [all, q, status, cat, managing]);
  const stat = useMemo(() => ({ total: all.length, active: all.filter(i => i.status === 'active').length, paused: all.filter(i => i.status === 'paused').length, hidden: all.filter(i => i.status === 'hidden').length }), [all]);
  const catCount = useMemo(() => { const m = new Map<string, number>(); for (const i of all) if (managing || i.status !== 'hidden') m.set(i.categoryId, (m.get(i.categoryId) ?? 0) + 1); return m; }, [all, managing]);

  const pages = Math.max(1, Math.ceil(visible.length / size)), cur = Math.min(page, pages), rows = visible.slice((cur - 1) * size, cur * size);
  useEffect(() => { setPage(1); }, [q, status, cat, size, mode]);
  useEffect(() => { setPicked(p => { const ids = new Set(all.map(i => i.id)), n = new Set([...p].filter(x => ids.has(x))); return n.size === p.size ? p : n; }); }, [all]);
  useEffect(() => { if (cat && d && !d.categories.some(c => c.id === cat)) setCat(''); }, [d, cat]);

  const patchLocal = (ids: string[], s: UtilStatus) => setD(x => x && { ...x, items: x.items.map(i => (ids.includes(i.id) ? { ...i, status: s } : i)) });
  async function toggle(i: UtilityDto, to?: UtilStatus) {
    const next: UtilStatus = to ?? (i.status === 'active' ? 'paused' : 'active'), before = i.status; patchLocal([i.id], next);
    try { await api(`/api/utilities/${i.id}`, { method: 'PATCH', json: { status: next } }); } catch (e) { patchLocal([i.id], before); notify.error(msg(e), 'Không đổi được trạng thái'); }
  }
  async function remove(i: UtilityDto) {
    if (!(await confirmDialog({ title: 'Xóa tiện ích', message: `Xóa tiện ích “${i.name}”? Thao tác này không thể hoàn tác.`, danger: true, confirmText: 'Xóa' }))) return;
    try { await api(`/api/utilities/${i.id}`, { method: 'DELETE' }); notify.success(`Đã xóa “${i.name}”.`); reload(); } catch (e) { notify.error(msg(e), 'Không xóa được'); }
  }
  async function bulk(action: UtilStatus | 'delete') {
    const ids = [...picked];
    if (action === 'delete' && !(await confirmDialog({ title: 'Xóa tiện ích đã chọn', message: `Xóa ${ids.length} tiện ích đã chọn? Thao tác này không thể hoàn tác.`, danger: true, confirmText: 'Xóa' }))) return;
    try { const r = await api<{ done: number }>('/api/utilities/bulk', { method: 'POST', json: { ids, action } }); notify.success(action === 'delete' ? `Đã xóa ${r.done} tiện ích.` : `Đã chuyển ${r.done} tiện ích sang “${UTIL_STATUS_LABEL[action]}”.`); setPicked(new Set()); reload(); }
    catch (e) { notify.error(msg(e), 'Không thực hiện được'); }
  }
  const allOnPage = rows.length > 0 && rows.every(r => picked.has(r.id));
  const togglePage = () => setPicked(p => { const n = new Set(p); if (allOnPage) rows.forEach(r => n.delete(r.id)); else rows.forEach(r => n.add(r.id)); return n; });
  const filtered = !!(q.trim() || status || cat);
  const clear = () => { setQ(''); setStatus(''); setCat(''); };

  const kpis = [
    { k: '' as const, label: 'Tổng tiện ích', n: stat.total, I: Link2, tone: 'bg-blue-100 text-blue-600' }, { k: 'active' as const, label: 'Đang hoạt động', n: stat.active, I: CheckCircle2, tone: 'bg-emerald-100 text-emerald-600' },
    { k: 'paused' as const, label: 'Tạm dừng', n: stat.paused, I: PauseCircle, tone: 'bg-slate-100 text-slate-500' }, { k: 'hidden' as const, label: 'Đã ẩn', n: stat.hidden, I: EyeOff, tone: 'bg-violet-100 text-violet-600' }];

  return (<div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/20"><Link2 size={22} /></span>
      <div><h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">{managing ? 'Quản lý tiện ích' : 'Tiện ích'}</h1><p className="text-sm text-slate-500">{managing ? 'Quản lý các đường link tiện ích, công cụ hỗ trợ cho người dùng CRM.' : 'Các công cụ và đường link hữu ích dùng chung cho cả đội ngũ.'}</p></div></div>
      <div className="flex flex-wrap items-center gap-2">
        {manage && <div role="group" aria-label="Chế độ xem" className="flex overflow-hidden rounded-xl border border-slate-200 bg-white text-sm font-medium">
          {([['use', 'Truy cập', LayoutGrid], ['manage', 'Quản lý', Settings2]] as const).map(([k, l, I]) => <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)} className={`flex h-10 items-center gap-1.5 px-3 ${mode === k ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}><I size={15} />{l}</button>)}</div>}
        {manage && <button type="button" onClick={() => setForm('new')} className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"><Plus size={16} />Thêm tiện ích</button>}</div></div>
    {err && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{err}</p>}

    {managing && <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{kpis.map(({ k, label, n, I, tone }) => (
      <button key={label} type="button" aria-pressed={status === k && k !== ''} onClick={() => setStatus(s => (s === k ? '' : k))}
        className={`flex items-center gap-3 rounded-2xl border bg-white p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:border-blue-200 ${status === k && k !== '' ? 'border-blue-500 ring-2 ring-blue-100' : 'border-slate-200/80'}`}>
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${tone}`}><I size={20} /></span><span><b className="block text-2xl leading-tight text-slate-900">{n}</b><span className="text-sm text-slate-500">{label}</span></span></button>))}</div>}

    <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <label className="relative min-w-[12rem] flex-1"><Search size={16} className="pointer-events-none absolute left-3 top-3 text-slate-400" /><input value={q} onChange={e => setQ(e.target.value)} aria-label="Tìm tiện ích" placeholder="Tìm theo tên, mô tả hoặc đường link… (không cần gõ dấu)"
        className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm outline-none focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100" /></label>
      {managing && <select aria-label="Trạng thái" className={sel} value={status} onChange={e => setStatus(e.target.value as '' | UtilStatus)}><option value="">Tất cả trạng thái</option>{UTIL_STATUS.map(s => <option key={s} value={s}>{UTIL_STATUS_LABEL[s]}</option>)}</select>}
      <select aria-label="Danh mục" className={sel} value={cat} onChange={e => setCat(e.target.value)}><option value="">Tất cả danh mục</option>{d?.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      {managing && <button type="button" onClick={() => setCatOpen(true)} className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 px-3 text-sm text-slate-600 hover:bg-slate-50"><Settings2 size={15} />Danh mục</button>}
      {filtered && <button type="button" onClick={clear} className="inline-flex h-10 items-center gap-1 whitespace-nowrap rounded-xl px-3 text-sm text-slate-500 hover:bg-slate-100"><X size={14} />Xóa lọc</button>}
      <button type="button" onClick={reload} disabled={spin} className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 px-3 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-60"><RefreshCw size={15} className={spin ? 'animate-spin' : ''} />Làm mới</button></div>

    {!d && !err && <p className="p-8 text-center text-sm text-slate-500">Đang tải…</p>}
    {d && visible.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">{filtered ? <SearchX size={32} className="mx-auto text-slate-300" /> : <Link2 size={32} className="mx-auto text-slate-300" />}
      <p className="mt-2 text-sm font-medium text-slate-700">{filtered ? 'Không có tiện ích phù hợp bộ lọc.' : 'Chưa có tiện ích nào.'}</p>
      {!filtered && manage && <button type="button" onClick={() => setForm('new')} className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"><Plus size={15} />Thêm tiện ích đầu tiên</button>}</div>}

    {d && !managing && visible.length > 0 && <>
      <div className="flex flex-wrap gap-1.5" aria-label="Lọc theo danh mục">
        {[{ id: '', name: 'Tất cả', n: [...catCount.values()].reduce((a, b) => a + b, 0) }, ...d.categories.filter(c => catCount.get(c.id)).map(c => ({ id: c.id, name: c.name, n: catCount.get(c.id) ?? 0 }))].map(c => (
          <button key={c.id || 'all'} type="button" onClick={() => setCat(c.id)} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${cat === c.id ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}>{c.name}<span className={cat === c.id ? 'text-white/80' : 'text-slate-400'}>{c.n}</span></button>))}</div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{visible.map(i => {
        const off = i.status !== 'active', body = (<>
          <div className="flex items-start gap-3"><UtilityIcon name={i.name} url={i.url} size={44} /><div className="min-w-0 flex-1"><h2 className="truncate text-sm font-semibold text-slate-900 group-hover:text-blue-700">{i.name}</h2><span className={`mt-1 inline-block max-w-full truncate rounded-full px-2 py-0.5 text-[11px] font-medium ${CAT_TONE[i.categoryColor]}`}>{i.categoryName}</span></div>
            {off ? <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">Tạm dừng</span> : <ExternalLink size={15} className="shrink-0 text-slate-300 group-hover:text-blue-600" />}</div>
          <p className="mt-2 line-clamp-2 min-h-[2.5rem] text-sm text-slate-500">{i.description || hostOf(i.url)}</p>
          <p className="mt-auto truncate pt-2 text-xs text-slate-400">{hostOf(i.url)}</p></>);
        return <li key={i.id}>{off
          ? <div aria-disabled="true" title="Tiện ích đang tạm dừng" className="flex h-full cursor-not-allowed flex-col rounded-2xl border border-slate-200/80 bg-white p-4 opacity-55 grayscale">{body}</div>
          : <a href={i.url} target="_blank" rel="noopener noreferrer" className="group flex h-full flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md">{body}</a>}</li>; })}</ul></>}

    {d && managing && visible.length > 0 && <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      {picked.size > 0 && <div className="flex flex-wrap items-center gap-2 border-b border-blue-100 bg-blue-50 px-4 py-2 text-sm"><b className="text-blue-800">Đã chọn {picked.size}</b>
        {(['active', 'paused', 'hidden'] as const).map(s => <button key={s} type="button" onClick={() => void bulk(s)} className="h-8 rounded-lg border border-blue-200 bg-white px-3 text-xs font-medium text-blue-700 hover:bg-blue-100">{s === 'active' ? 'Kích hoạt' : s === 'paused' ? 'Tạm dừng' : 'Ẩn'}</button>)}
        <button type="button" onClick={() => void bulk('delete')} className="h-8 rounded-lg border border-red-200 bg-white px-3 text-xs font-medium text-red-600 hover:bg-red-50">Xóa</button>
        <button type="button" onClick={() => setPicked(new Set())} className="ml-auto text-xs text-slate-500 hover:underline">Bỏ chọn</button></div>}
      <div className="overflow-x-auto"><table className="w-full min-w-[56rem] text-sm"><thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500"><tr>
        <th className="w-10 p-3"><input type="checkbox" aria-label="Chọn tất cả trên trang" checked={allOnPage} onChange={togglePage} className="h-4 w-4 rounded border-slate-300" /></th>
        <th className="p-3">Tên tiện ích</th><th className="p-3">Danh mục</th><th className="p-3">Mô tả</th><th className="p-3">Đường link</th><th className="p-3">Trạng thái</th><th className="p-3 text-right">Thao tác</th></tr></thead>
        <tbody>{rows.map(i => (<tr key={i.id} className={`border-t border-slate-100 hover:bg-slate-50/70 ${picked.has(i.id) ? 'bg-blue-50/50' : ''}`}>
          <td className="p-3"><input type="checkbox" aria-label={`Chọn ${i.name}`} checked={picked.has(i.id)} onChange={() => setPicked(p => { const n = new Set(p); if (n.has(i.id)) n.delete(i.id); else n.add(i.id); return n; })} className="h-4 w-4 rounded border-slate-300" /></td>
          <td className="p-3"><div className="flex items-center gap-3"><UtilityIcon name={i.name} url={i.url} /><span className="font-semibold text-slate-900">{i.name}</span></div></td>
          <td className="p-3"><span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${CAT_TONE[i.categoryColor]}`}>{i.categoryName}</span></td>
          <td className="max-w-[16rem] p-3 text-slate-600"><span className="line-clamp-2">{i.description || '—'}</span></td>
          <td className="max-w-[15rem] p-3"><a href={i.url} target="_blank" rel="noopener noreferrer" title={i.url} className="inline-flex max-w-full items-center gap-1.5 text-blue-600 hover:underline"><Link2 size={13} className="shrink-0" /><span className="truncate">{i.url}</span><ExternalLink size={13} className="shrink-0" /></a></td>
          <td className="p-3">{i.status === 'hidden'
            ? <button type="button" onClick={() => void toggle(i, 'active')} title="Bấm để hiện lại (Đang hoạt động)" className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-700 hover:bg-violet-100"><EyeOff size={13} />Đã ẩn</button>
            : <label className="inline-flex cursor-pointer items-center gap-2"><button type="button" role="switch" aria-checked={i.status === 'active'} aria-label={`${i.name}: ${UTIL_STATUS_LABEL[i.status]}`} onClick={() => void toggle(i)} className={`relative h-6 w-11 shrink-0 rounded-full transition ${i.status === 'active' ? 'bg-blue-600' : 'bg-slate-300'}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${i.status === 'active' ? 'left-[22px]' : 'left-0.5'}`} /></button>
              <span className={`whitespace-nowrap text-xs font-medium ${i.status === 'active' ? 'text-emerald-600' : 'text-slate-400'}`}>{UTIL_STATUS_LABEL[i.status]}</span></label>}</td>
          <td className="p-3"><div className="flex justify-end gap-1.5"><button type="button" onClick={() => setForm(i)} className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"><Pencil size={13} />Sửa</button>
            <button type="button" onClick={() => void remove(i)} className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-100 bg-red-50 px-2.5 text-xs font-medium text-red-600 hover:bg-red-100"><Trash2 size={13} />Xóa</button></div></td></tr>))}</tbody></table></div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-sm text-slate-500">
        <span>Hiển thị {(cur - 1) * size + 1} – {Math.min(cur * size, visible.length)} trong {visible.length} tiện ích</span>
        <div className="flex items-center gap-1.5">
          <button type="button" aria-label="Trang trước" disabled={cur <= 1} onClick={() => setPage(cur - 1)} className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 disabled:opacity-40"><ChevronLeft size={16} /></button>
          {pageList(cur, pages).map((p, n) => p === 0 ? <span key={`g${n}`} className="px-1">…</span> : <button key={p} type="button" aria-current={p === cur ? 'page' : undefined} onClick={() => setPage(p)} className={`h-9 min-w-9 rounded-lg px-2 text-sm font-medium ${p === cur ? 'bg-blue-600 text-white' : 'border border-slate-200 hover:bg-slate-50'}`}>{p}</button>)}
          <button type="button" aria-label="Trang sau" disabled={cur >= pages} onClick={() => setPage(cur + 1)} className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 disabled:opacity-40"><ChevronRight size={16} /></button>
          <select aria-label="Số dòng mỗi trang" value={size} onChange={e => setSize(Number(e.target.value))} className="ml-1 h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm">{PAGE_SIZES.map(n => <option key={n} value={n}>{n} / trang</option>)}</select></div></div></div>}

    {form && d && <UtilityForm initial={form === 'new' ? undefined : form} categories={d.categories} onClose={() => setForm(null)} onSaved={() => { setForm(null); reload(); }} onManageCategories={() => setCatOpen(true)} />}
    {catOpen && d && <CategoryManager categories={d.categories} onClose={() => setCatOpen(false)} onChanged={reload} />}
  </div>);
}

/** Danh sách số trang rút gọn: 1 … 4 5 6 … 20 (0 = dấu …). */
function pageList(cur: number, total: number): number[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const set = new Set([1, total, cur - 1, cur, cur + 1].filter(n => n >= 1 && n <= total)), out: number[] = [];
  [...set].sort((a, b) => a - b).forEach((n, i, a) => { if (i && n - a[i - 1] > 1) out.push(0); out.push(n); }); return out;
}
