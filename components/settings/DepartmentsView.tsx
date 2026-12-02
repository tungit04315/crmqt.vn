'use client';
import { useCallback, useEffect, useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { ErrorBanner, focusRing, ghostBtn, panel, Skeleton } from '@/components/ui/kit';

interface Dep { id: string; name: string; members: number }
const msg = (e: unknown) => (e instanceof ApiError ? e.message : 'Có lỗi xảy ra. Vui lòng thử lại.');
const inputCls = `h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm ${focusRing}`;

export default function DepartmentsView() {
  const [d, setD] = useState<{ departments: Dep[]; can: { edit: boolean } } | null>(null), [err, setErr] = useState(''), [name, setName] = useState(''), [edit, setEdit] = useState<{ id: string; name: string } | null>(null), [busy, setBusy] = useState(false);
  const load = useCallback(async () => { try { setD(await api('/api/departments')); } catch (e) { setErr(msg(e)); } }, []);
  useEffect(() => { void load(); }, [load]);
  const run = async (fn: () => Promise<unknown>) => { setBusy(true); setErr(''); try { await fn(); await load(); return true; } catch (e) { setErr(msg(e)); return false; } finally { setBusy(false); } };
  return (<div className="space-y-4">
    <div><h1 className="text-xl font-bold text-slate-900">Phòng ban</h1><p className="text-sm text-slate-500">Phòng ban dùng để phân quyền "dữ liệu phòng mình" và lọc báo cáo.</p></div>
    {err && <ErrorBanner>{err}</ErrorBanner>}
    {d?.can.edit && <form className="flex gap-2" onSubmit={async e => { e.preventDefault(); if (await run(() => api('/api/departments', { method: 'POST', json: { name } }))) setName(''); }}>
      <input aria-label="Tên phòng ban mới" className={`${inputCls} w-full max-w-sm`} placeholder="Tên phòng ban mới" value={name} onChange={e => setName(e.target.value)} maxLength={80} />
      <button type="submit" disabled={busy || name.trim().length < 2} className={`inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 ${focusRing}`}><Plus size={16} />Thêm</button></form>}
    <div className={`${panel} divide-y divide-slate-100`}>{!d ? <div className="p-3"><Skeleton className="h-10" /></div> : !d.departments.length ? <p className="p-8 text-center text-sm text-slate-400">Chưa có phòng ban nào.</p> : d.departments.map(x => (
      <div key={x.id} className="flex items-center gap-3 p-3">
        {edit?.id === x.id ? (<form className="flex flex-1 gap-2" onSubmit={async e => { e.preventDefault(); if (await run(() => api(`/api/departments/${x.id}`, { method: 'PATCH', json: { name: edit.name } }))) setEdit(null); }}>
          <input autoFocus aria-label="Tên phòng ban" className={`${inputCls} flex-1`} value={edit.name} onChange={e => setEdit({ id: x.id, name: e.target.value })} maxLength={80} />
          <button type="submit" aria-label="Lưu" disabled={busy} className={`${ghostBtn} !px-2.5 text-emerald-600`}><Check size={14} /></button><button type="button" aria-label="Hủy" onClick={() => setEdit(null)} className={`${ghostBtn} !px-2.5`}><X size={14} /></button></form>)
          : (<><div className="min-w-0 flex-1"><b className="block truncate text-slate-900">{x.name}</b><span className="text-xs text-slate-500">{x.members} nhân viên</span></div>
            {d.can.edit && <div className="flex gap-1.5"><button type="button" aria-label={`Đổi tên ${x.name}`} onClick={() => setEdit({ id: x.id, name: x.name })} className={`${ghostBtn} !px-2.5`}><Pencil size={14} /></button>
              <button type="button" aria-label={`Xóa ${x.name}`} disabled={busy} onClick={() => window.confirm(`Xóa phòng ban "${x.name}"?`) && run(() => api(`/api/departments/${x.id}`, { method: 'DELETE' }))} className={`${ghostBtn} !px-2.5 text-red-600`}><Trash2 size={14} /></button></div>}</>)}
      </div>))}</div>
  </div>);
}
