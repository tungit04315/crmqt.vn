'use client';
import { useEffect, useState } from 'react';
import * as Icons from 'lucide-react';
import { api } from '@/lib/api';
import { EVENT_TYPES, fmtVn, vnDateOfIso, vnTime, type CalEvent, type EventInput, type EventType } from '@/lib/calendar-core';
import { notify, confirmDelete } from '@/components/ui/notify';

const inp = 'h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50 disabled:text-slate-500';
const lbl = 'mb-1 block text-xs font-medium text-slate-600';
interface Person { uid: string; displayName: string }
export interface Draft { id?: string; date: string; time?: string }

function init(d: Draft, e?: CalEvent): EventInput {
  if (e) return { title: e.title, type: (e.meta?.type ?? 'other') as EventType, allDay: e.allDay, startDate: vnDateOfIso(e.start), endDate: vnDateOfIso(e.end ?? e.start), startTime: e.allDay ? '09:00' : vnTime(e.start), endTime: e.allDay ? '10:00' : vnTime(e.end ?? e.start), location: e.meta?.location ?? '', note: e.meta?.note ?? '', attendeeUids: (e.meta?.attendees ?? []).map(a => a.uid) };
  const h = d.time ?? '09:00', end = `${String(Math.min(23, Number(h.slice(0, 2)) + 1)).padStart(2, '0')}:${h.slice(3)}`;
  return { title: '', type: 'meeting', allDay: false, startDate: d.date, endDate: d.date, startTime: h, endTime: end > h ? end : '23:59', location: '', note: '', attendeeUids: [] };
}
export default function EventModal({ draft, event, onClose, onSaved }: { draft: Draft; event?: CalEvent; onClose: () => void; onSaved: () => void }) {
  const readOnly = !!event && !event.editable;
  const [v, setV] = useState<EventInput>(() => init(draft, event)), [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  const [people, setPeople] = useState<Person[]>([]), [q, setQ] = useState('');
  useEffect(() => { api<{ users: Person[] }>('/api/calendar/people').then(r => setPeople(r.users)).catch(() => setPeople([])); }, []);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k); }, [onClose]);
  const set = <K extends keyof EventInput>(k: K, x: EventInput[K]) => setV(p => ({ ...p, [k]: x }));
  const names = new Map([...people.map(p => [p.uid, p.displayName] as const), ...(event?.meta?.attendees ?? []).map(a => [a.uid, a.name] as const)]);
  const cand = people.filter(p => !v.attendeeUids.includes(p.uid) && (!q || p.displayName.toLowerCase().includes(q.toLowerCase()))).slice(0, 6);
  async function save(e: React.FormEvent) {
    e.preventDefault(); if (busy) return;
    if (!v.title.trim()) return setErr('Vui lòng nhập tiêu đề.');
    setBusy(true); setErr(null);
    try { await api(event ? `/api/calendar/${event.id}` : '/api/calendar', { method: event ? 'PATCH' : 'POST', json: v }); notify.success(event ? 'Đã cập nhật lịch.' : 'Đã tạo lịch.'); onSaved(); }
    catch (x) { setErr((x as Error).message || 'Không lưu được lịch.'); } finally { setBusy(false); }
  }
  async function remove() {
    if (!event || busy || !(await confirmDelete(`lịch “${event.title}”`))) return;
    setBusy(true); try { await api(`/api/calendar/${event.id}`, { method: 'DELETE' }); notify.success('Đã xóa lịch.'); onSaved(); } catch (x) { setErr((x as Error).message || 'Không xóa được.'); } finally { setBusy(false); }
  }
  return (<div className="fixed inset-0 z-50 grid place-items-end bg-slate-900/40 p-0 backdrop-blur-[2px] sm:place-items-center sm:p-4" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <form onSubmit={save} noValidate role="dialog" aria-modal="true" aria-label={event ? 'Chi tiết lịch' : 'Tạo lịch'} className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><h2 className="text-base font-semibold text-slate-900">{readOnly ? 'Lời mời tham dự' : event ? 'Sửa lịch' : 'Tạo lịch mới'}</h2>
        <button type="button" onClick={onClose} aria-label="Đóng" className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"><Icons.X size={18} /></button></div>
      <div className="space-y-4 overflow-y-auto px-5 py-4">
        {err && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-600">{err}</p>}
        {readOnly && <p className="rounded-lg bg-indigo-50 p-3 text-xs text-indigo-800">Lịch do {event!.ownerName} tạo — bạn chỉ xem được.</p>}
        <div><label className={lbl} htmlFor="ev-title">Tiêu đề *</label><input id="ev-title" autoFocus={!readOnly} disabled={readOnly} className={inp} value={v.title} maxLength={200} onChange={e => set('title', e.target.value)} placeholder="VD: Họp chốt báo giá với khách A" /></div>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Loại lịch">{EVENT_TYPES.map(t => <button type="button" key={t.key} role="radio" aria-checked={v.type === t.key} disabled={readOnly} onClick={() => set('type', t.key)} className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition ${v.type === t.key ? 'bg-indigo-600 text-white ring-indigo-600' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50'}`}>{t.label}</button>)}</div>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700"><input type="checkbox" disabled={readOnly} checked={v.allDay} onChange={e => set('allDay', e.target.checked)} className="h-4 w-4 rounded border-slate-300" />Cả ngày</label>
        <div className="grid grid-cols-2 gap-3">
          <div><label className={lbl} htmlFor="ev-sd">Bắt đầu</label><input id="ev-sd" type="date" disabled={readOnly} className={inp} value={v.startDate} onChange={e => setV(p => ({ ...p, startDate: e.target.value, endDate: p.endDate < e.target.value ? e.target.value : p.endDate }))} /></div>
          {!v.allDay ? <div><label className={lbl} htmlFor="ev-st">Giờ bắt đầu</label><input id="ev-st" type="time" disabled={readOnly} className={inp} value={v.startTime} onChange={e => set('startTime', e.target.value)} /></div> : <div />}
          <div><label className={lbl} htmlFor="ev-ed">Kết thúc</label><input id="ev-ed" type="date" min={v.startDate} disabled={readOnly} className={inp} value={v.endDate} onChange={e => set('endDate', e.target.value)} /></div>
          {!v.allDay ? <div><label className={lbl} htmlFor="ev-et">Giờ kết thúc</label><input id="ev-et" type="time" disabled={readOnly} className={inp} value={v.endTime} onChange={e => set('endTime', e.target.value)} /></div> : <div />}</div>
        <div><label className={lbl} htmlFor="ev-loc">Địa điểm / liên kết họp</label><input id="ev-loc" disabled={readOnly} className={inp} value={v.location} maxLength={200} onChange={e => set('location', e.target.value)} placeholder="Phòng họp, địa chỉ khách hàng, link Meet/Zoom…" /></div>
        <div><span className={lbl}>Người tham dự</span>
          <div className="flex flex-wrap gap-1.5">{v.attendeeUids.map(u => <span key={u} className="inline-flex items-center gap-1 rounded-full bg-slate-100 py-1 pl-2.5 pr-1.5 text-xs text-slate-700">{names.get(u) ?? u}{!readOnly && <button type="button" aria-label="Bỏ người này" onClick={() => set('attendeeUids', v.attendeeUids.filter(x => x !== u))} className="grid h-4 w-4 place-items-center rounded-full hover:bg-slate-200"><Icons.X size={11} /></button>}</span>)}</div>
          {!readOnly && <div className="relative mt-2"><input className={inp} placeholder="Tìm đồng nghiệp để mời…" value={q} onChange={e => setQ(e.target.value)} />
            {q && <ul className="absolute z-10 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg">{cand.map(p => <li key={p.uid}><button type="button" onClick={() => { set('attendeeUids', [...v.attendeeUids, p.uid]); setQ(''); }} className="w-full px-3 py-2 text-left text-sm hover:bg-slate-50">{p.displayName}</button></li>)}{!cand.length && <li className="px-3 py-2 text-sm text-slate-400">Không tìm thấy.</li>}</ul>}</div>}</div>
        <div><label className={lbl} htmlFor="ev-note">Ghi chú</label><textarea id="ev-note" disabled={readOnly} className="min-h-[72px] w-full rounded-lg border border-slate-200 p-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50" maxLength={2000} value={v.note} onChange={e => set('note', e.target.value)} /></div>
        {readOnly && <p className="text-xs text-slate-400">{fmtVn(vnDateOfIso(event!.start))}</p>}
      </div>
      <div className="flex items-center gap-2 border-t border-slate-100 px-5 py-3">
        {event?.editable && <button type="button" onClick={remove} disabled={busy} className="mr-auto inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"><Icons.Trash2 size={15} />Xóa</button>}
        <button type="button" onClick={onClose} className="ml-auto h-10 rounded-lg border border-slate-200 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">{readOnly ? 'Đóng' : 'Hủy'}</button>
        {!readOnly && <button disabled={busy} className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-70">{busy && <Icons.Loader2 size={15} className="animate-spin" />}{event ? 'Lưu thay đổi' : 'Tạo lịch'}</button>}
      </div></form></div>);
}
