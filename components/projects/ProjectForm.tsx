'use client';
import { useState, type FormEvent } from 'react';
import { Alert, FormFooter, L, area, inp } from '@/components/ui/form';
import type { StaffRef } from '@/types/project';
import { MAX_MEMBERS } from '@/lib/project-core';
import { errMsg } from './ui';

export interface PFormValue { name: string; description: string; managerUid: string; memberUids: string[]; startDate: string; endDate: string }
/** Biểu mẫu dự án dùng chung cho tạo mới và chỉnh sửa. `lockManager`: người quản lý dự án không được tự đổi người quản lý. */
export default function ProjectForm({ initial, staff, label, lockManager, onSubmit, onClose }: { initial: PFormValue; staff: StaffRef[]; label: string; lockManager?: boolean; onSubmit: (v: PFormValue) => Promise<void>; onClose: () => void }) {
  const [v, setV] = useState(initial), [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null), [q, setQ] = useState('');
  const set = <K extends keyof PFormValue>(k: K, x: PFormValue[K]) => setV(p => ({ ...p, [k]: x }));
  const nameOf = (u: string) => staff.find(s => s.uid === u)?.displayName ?? u;
  const shown = staff.filter(s => s.uid !== v.managerUid && (!q || s.displayName.toLowerCase().includes(q.toLowerCase())));
  async function submit(e: FormEvent) { e.preventDefault(); setBusy(true); setErr(null); try { await onSubmit(v); } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); } }
  return (<form onSubmit={submit} className="grid gap-3 md:grid-cols-2">
    <L t="Tên dự án *" wide><input className={inp} required maxLength={200} value={v.name} onChange={e => set('name', e.target.value)} /></L>
    <L t="Người quản lý dự án *" hint={lockManager ? 'Chỉ Quản lý trở lên được đổi người quản lý.' : 'Người chịu trách nhiệm chung, được sửa dự án và chuyển trạng thái.'}>
      <select className={inp} required disabled={lockManager} value={v.managerUid} onChange={e => set('managerUid', e.target.value)}><option value="">— Chọn người quản lý —</option>{!staff.some(s => s.uid === v.managerUid) && v.managerUid && <option value={v.managerUid}>{v.managerUid}</option>}{staff.map(s => <option key={s.uid} value={s.uid}>{s.displayName}</option>)}</select></L>
    <div className="grid grid-cols-2 gap-3"><L t="Bắt đầu"><input type="date" className={inp} value={v.startDate} onChange={e => set('startDate', e.target.value)} /></L><L t="Kết thúc dự kiến"><input type="date" className={inp} min={v.startDate || undefined} value={v.endDate} onChange={e => set('endDate', e.target.value)} /></L></div>
    <L t="Mô tả" wide><textarea className={area} maxLength={4000} value={v.description} onChange={e => set('description', e.target.value)} placeholder="Phạm vi, yêu cầu chính, lưu ý cho đội triển khai…" /></L>
    <div className="md:col-span-2"><div className="mb-1 flex items-center justify-between text-xs font-medium text-slate-600"><span>Thành viên ({v.memberUids.length}/{MAX_MEMBERS})</span>
      <input value={q} onChange={e => setQ(e.target.value)} placeholder="Tìm nhân sự…" className="h-7 w-44 rounded-md border border-slate-200 px-2 text-xs font-normal outline-none focus:border-blue-500" /></div>
      {v.memberUids.length > 0 && <div className="mb-2 flex flex-wrap gap-1.5">{v.memberUids.map(u => <button type="button" key={u} onClick={() => set('memberUids', v.memberUids.filter(x => x !== u))} className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs text-blue-700 hover:bg-blue-100" title="Bấm để bỏ">{nameOf(u)} ✕</button>)}</div>}
      <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 p-1">{shown.length ? shown.map(s => <label key={s.uid} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-slate-50"><input type="checkbox" checked={v.memberUids.includes(s.uid)} disabled={!v.memberUids.includes(s.uid) && v.memberUids.length >= MAX_MEMBERS}
        onChange={e => set('memberUids', e.target.checked ? [...v.memberUids, s.uid] : v.memberUids.filter(x => x !== s.uid))} />{s.displayName}</label>) : <p className="p-2 text-xs text-slate-400">Không có nhân sự phù hợp.</p>}</div></div>
    {err && <div className="md:col-span-2"><Alert>{err}</Alert></div>}
    <div className="md:col-span-2"><FormFooter busy={busy} label={label} onClose={onClose} /></div></form>);
}
