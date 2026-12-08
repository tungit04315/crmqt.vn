'use client';
// Lịch tổng hợp kiểu Calendar View hiện đại: Tháng / Tuần / Ngày / Danh sách. Dữ liệu từ /api/calendar (đã phân quyền ở máy chủ).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import * as Icons from 'lucide-react';
import { api } from '@/lib/api';
import {
  SOURCES, WEEKDAYS, addDays, byStart, daysOf, fmtVn, layoutDay, monthCells, startOfWeek, vnDate, vnDateOfIso, vnTime, weekdayLabel, type CalEvent, type CalSource,
} from '@/lib/calendar-core';
import { panel } from '@/components/ui/kit';
import { SRC, evStyle } from './theme';
import EventModal, { type Draft } from './EventModal';
import { EventTipProvider, useEventTip } from './EventTip';
import TipBubble from '@/components/ui/TipBubble';

type View = 'month' | 'week' | 'day' | 'agenda';
const VIEWS: { key: View; label: string }[] = [{ key: 'month', label: 'Tháng' }, { key: 'week', label: 'Tuần' }, { key: 'day', label: 'Ngày' }, { key: 'agenda', label: 'Danh sách' }];
const HOUR_PX = 52, MON = ['Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6', 'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12'];
interface Data { events: CalEvent[]; today: string; partial: boolean }
const lsGet = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* bỏ qua */ } };

function rangeFor(view: View, cur: string): [string, string] {
  if (view === 'month') { const c = monthCells(cur); return [c[0], c[41]]; }
  if (view === 'week') { const s = startOfWeek(cur); return [s, addDays(s, 6)]; }
  if (view === 'day') return [cur, cur];
  return [cur, addDays(cur, 34)];
}
function titleFor(view: View, cur: string) {
  const m = `${MON[Number(cur.slice(5, 7)) - 1]}, ${cur.slice(0, 4)}`;
  if (view === 'month') return m;
  if (view === 'day') return `${weekdayLabel(cur)}, ${fmtVn(cur)}`;
  if (view === 'week') { const s = startOfWeek(cur), e = addDays(s, 6); return `${s.slice(8)}/${s.slice(5, 7)} – ${e.slice(8)}/${e.slice(5, 7)}/${e.slice(0, 4)}`; }
  return `Từ ${fmtVn(cur)}`;
}
const timeLabel = (e: CalEvent) => (e.allDay ? 'Cả ngày' : e.end ? `${vnTime(e.start)} – ${vnTime(e.end)}` : vnTime(e.start));

function Pill({ e, onPick }: { e: CalEvent; onPick: (e: CalEvent) => void }) {
  const st = evStyle(e), tip = useEventTip();
  return (<button type="button" onClick={ev => { ev.stopPropagation(); onPick(e); }} {...tip(e)}
    className={`flex w-full items-center gap-1 truncate rounded-md px-1.5 py-[3px] text-left text-[11px] font-medium leading-tight ring-1 ring-inset transition hover:brightness-95 ${st.chip}`}>
    <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${st.dot}`} />{!e.allDay && <span className="shrink-0 tabular-nums opacity-70">{vnTime(e.start)}</span>}<span className={`truncate ${st.text}`}>{e.title}</span></button>);
}

export default function CalendarView() {
  const [view, setView] = useState<View>('month'), [cur, setCur] = useState(() => vnDate(Date.now())), [sel, setSel] = useState(() => vnDate(Date.now()));
  const [data, setData] = useState<Data | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState<string | null>(null);
  const [off, setOff] = useState<Set<CalSource>>(new Set()), [mineOnly, setMineOnly] = useState(true), [me, setMe] = useState('');
  const [modal, setModal] = useState<{ draft: Draft; event?: CalEvent } | null>(null), [detail, setDetail] = useState<CalEvent | null>(null);
  const seq = useRef(0), today = data?.today ?? vnDate(Date.now());
  useEffect(() => { const t = setTimeout(() => { const v = lsGet('cal.view') as View | null; if (v && VIEWS.some(x => x.key === v)) setView(v); if (lsGet('cal.mine') === '0') setMineOnly(false); try { setOff(new Set(JSON.parse(lsGet('cal.off') ?? '[]'))); } catch { /* bỏ qua */ } }, 0); return () => clearTimeout(t); }, []);
  useEffect(() => { // máy chưa có lựa chọn riêng → dùng mặc định đã lưu ở Tùy chọn của tôi
    if (lsGet('cal.view') !== null && lsGet('cal.mine') !== null) return;
    let alive = true;
    api<{ preferences: { calendarView: View; calendarMineOnly: boolean } }>('/api/me').then(r => { if (!alive) return; if (lsGet('cal.view') === null) setView(r.preferences.calendarView); if (lsGet('cal.mine') === null) setMineOnly(r.preferences.calendarMineOnly); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  const [from, to] = useMemo(() => rangeFor(view, cur), [view, cur]);
  const load = useCallback(async () => {
    const my = ++seq.current; setLoading(true);
    try { const r = await api<Data & { me: { uid: string } }>(`/api/calendar?from=${from}&to=${to}`); if (my !== seq.current) return; setData(r); setMe(r.me.uid); setError(null); }
    catch (e) { if (my === seq.current) setError((e as Error).message || 'Không tải được lịch.'); } finally { if (my === seq.current) setLoading(false); }
  }, [from, to]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  const setV = (v: View) => { setView(v); lsSet('cal.view', v); };
  const toggle = (k: CalSource) => setOff(p => { const n = new Set(p); if (n.has(k)) n.delete(k); else n.add(k); lsSet('cal.off', JSON.stringify([...n])); return n; });
  const events = useMemo(() => (data?.events ?? []).filter(e => !off.has(e.source) && (!mineOnly || e.ownerUid === me || e.meta?.mine === false)), [data, off, mineOnly, me]);
  const byDay = useMemo(() => { const m = new Map<string, CalEvent[]>(); for (const e of events) for (const d of daysOf(e)) m.set(d, [...(m.get(d) ?? []), e]); m.forEach(l => l.sort(byStart)); return m; }, [events]);
  const counts = useMemo(() => { const c: Partial<Record<CalSource, number>> = {}; for (const e of data?.events ?? []) c[e.source] = (c[e.source] ?? 0) + 1; return c; }, [data]);
  const go = (n: number) => { const step = view === 'month' ? 0 : view === 'week' ? 7 : view === 'day' ? 1 : 30; if (view === 'month') { const y = Number(cur.slice(0, 4)), m = Number(cur.slice(5, 7)) - 1 + n; const t = `${y + Math.floor(m / 12)}-${String(((m % 12) + 12) % 12 + 1).padStart(2, '0')}-01`; setCur(t); setSel(t); } else { const d = addDays(cur, step * n); setCur(d); setSel(d); } };
  const goToday = () => { setCur(today); setSel(today); };
  const create = (date: string, time?: string) => setModal({ draft: { date, time } });
  const pick = (e: CalEvent) => { setDetail(e); setSel(vnDateOfIso(e.start)); };
  const dayList = byDay.get(sel) ?? [];
  const cells = view === 'month' ? monthCells(cur) : [];
  const weekDays = view === 'week' ? Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(cur), i)) : view === 'day' ? [cur] : [];
  const agenda = useMemo(() => { const days = [...byDay.keys()].filter(d => d >= from && d <= to).sort(); return days.map(d => [d, byDay.get(d)!] as const); }, [byDay, from, to]);

  return (<EventTipProvider><div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
    <section className={`${panel} min-w-0 overflow-hidden`} aria-label="Lịch">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3">
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => go(-1)} aria-label="Trước" className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"><Icons.ChevronLeft size={18} /></button>
          <button type="button" onClick={() => go(1)} aria-label="Sau" className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"><Icons.ChevronRight size={18} /></button>
          <button type="button" onClick={goToday} className="ml-1 h-9 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50">Hôm nay</button></div>
        <h2 className="min-w-[150px] text-lg font-semibold tracking-tight text-slate-900" aria-live="polite">{titleFor(view, cur)}</h2>
        {loading && <Icons.Loader2 size={16} className="animate-spin text-slate-400" aria-label="Đang tải" />}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <label className="group/tip relative flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600"><input type="checkbox" checked={mineOnly} onChange={e => { setMineOnly(e.target.checked); lsSet('cal.mine', e.target.checked ? '1' : '0'); }} className="h-3.5 w-3.5 rounded border-slate-300" />Chỉ của tôi<TipBubble>Tắt để xem cả mốc của nhân viên trong phạm vi bạn được xem</TipBubble></label>
          <div className="flex gap-0.5 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Kiểu xem">{VIEWS.map(v => <button key={v.key} role="tab" aria-selected={view === v.key} onClick={() => setV(v.key)} className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${view === v.key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>{v.label}</button>)}</div>
          <button type="button" onClick={() => create(sel)} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-sm font-medium text-white shadow-sm hover:bg-blue-700"><Icons.Plus size={16} />Tạo lịch</button></div></div>
      {error && <p role="alert" className="m-4 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}<button type="button" onClick={() => void load()} className="font-medium underline">Thử lại</button></p>}
      {data?.partial && <p className="mx-4 mt-3 rounded-lg bg-amber-50 p-2 text-xs text-amber-800">Một số nguồn dữ liệu rất lớn nên lịch có thể chưa hiển thị đầy đủ.</p>}

      {view === 'month' && (<div className={loading && !data ? 'opacity-60' : ''}>
        <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50/60 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-500">{WEEKDAYS.map((w, i) => <div key={w} className={`py-2 ${i > 4 ? 'text-slate-400' : ''}`}>{w}</div>)}</div>
        <div className="grid grid-cols-7">{cells.map((d, i) => {
          const list = byDay.get(d) ?? [], inMonth = d.slice(0, 7) === cur.slice(0, 7), isToday = d === today, isSel = d === sel;
          return (<div key={d} role="gridcell" tabIndex={0} aria-label={`${fmtVn(d)}, ${list.length} mục`} onClick={() => { setSel(d); setDetail(null); }} onDoubleClick={() => create(d)} onKeyDown={e => { if (e.key === 'Enter') setSel(d); }}
            className={`group relative min-h-[112px] cursor-pointer border-b border-r border-slate-100 p-1.5 transition-colors hover:bg-slate-50/80 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-400 ${i % 7 === 6 ? 'border-r-0' : ''} ${inMonth ? 'bg-white' : 'bg-slate-50/50'} ${isSel ? 'bg-blue-50/50' : ''}`}>
            <div className="mb-1 flex items-center justify-between"><span className={`grid h-6 min-w-6 place-items-center rounded-full px-1 text-xs font-semibold ${isToday ? 'bg-blue-600 text-white' : inMonth ? (i % 7 > 4 ? 'text-slate-400' : 'text-slate-700') : 'text-slate-300'}`}>{d === `${d.slice(0, 8)}01` ? `${Number(d.slice(8))}/${Number(d.slice(5, 7))}` : Number(d.slice(8))}</span>
              <button type="button" aria-label={`Tạo lịch ngày ${fmtVn(d)}`} onClick={e => { e.stopPropagation(); create(d); }} className="grid h-5 w-5 place-items-center rounded-md text-slate-300 opacity-0 transition hover:bg-slate-200 hover:text-slate-600 focus-visible:opacity-100 group-hover:opacity-100"><Icons.Plus size={13} /></button></div>
            <div className="space-y-[3px]">{list.slice(0, 3).map(e => <Pill key={e.id + d} e={e} onPick={pick} />)}
              {list.length > 3 && <button type="button" onClick={ev => { ev.stopPropagation(); setSel(d); setDetail(null); }} className="px-1 text-[11px] font-medium text-slate-500 hover:text-blue-600">+{list.length - 3} mục khác</button>}</div></div>);
        })}</div></div>)}

      {(view === 'week' || view === 'day') && <TimeGrid days={weekDays} byDay={byDay} today={today} onPick={pick} onCreate={create} />}

      {view === 'agenda' && (<div className="divide-y divide-slate-100">
        {agenda.map(([d, list]) => (<div key={d} className="flex gap-4 px-4 py-3">
          <button type="button" onClick={() => { setSel(d); setCur(d); setV('day'); }} className="w-14 shrink-0 text-center"><div className="text-[11px] font-semibold uppercase text-slate-400">{weekdayLabel(d)}</div><div className={`mx-auto mt-0.5 grid h-9 w-9 place-items-center rounded-full text-base font-semibold ${d === today ? 'bg-blue-600 text-white' : 'text-slate-800'}`}>{Number(d.slice(8))}</div><div className="mt-0.5 text-[11px] text-slate-400">{d.slice(5, 7)}/{d.slice(0, 4)}</div></button>
          <ul className="min-w-0 flex-1 space-y-1.5">{list.map(e => <AgendaRow key={e.id + d} e={e} onPick={pick} />)}</ul></div>))}
        {!agenda.length && !loading && <p className="p-10 text-center text-sm text-slate-400">Không có mục nào trong 5 tuần tới.</p>}
      </div>)}
    </section>

    <aside className="space-y-4">
      <div className={`${panel} p-4`}>
        {detail ? <Detail e={detail} onClose={() => setDetail(null)} onEdit={() => setModal({ draft: { date: vnDateOfIso(detail.start) }, event: detail })} />
          : (<><div className="mb-3 flex items-center justify-between"><div><div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{weekdayLabel(sel)}{sel === today ? ' · Hôm nay' : ''}</div><h3 className="text-base font-semibold text-slate-900">{fmtVn(sel)}</h3></div>
            <button type="button" onClick={() => create(sel)} className="grid h-8 w-8 place-items-center rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100" aria-label="Tạo lịch ngày này"><Icons.Plus size={16} /></button></div>
            {dayList.length ? <ul className="space-y-1.5">{dayList.map(e => <AgendaRow key={e.id} e={e} onPick={pick} />)}</ul> : <p className="py-6 text-center text-sm text-slate-400">Không có lịch trong ngày này.</p>}</>)}
      </div>
      <div className={`${panel} p-4`}>
        <h3 className="mb-2 text-sm font-semibold text-slate-900">Hiển thị</h3>
        <ul className="space-y-0.5">{SOURCES.map(s => { const on = !off.has(s.key); return (<li key={s.key}><button type="button" onClick={() => toggle(s.key)} aria-pressed={on} className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-[13px] transition hover:bg-slate-50">
          <span className={`grid h-4 w-4 place-items-center rounded ${on ? SRC[s.key].dot : 'bg-slate-200'}`}>{on && <Icons.Check size={11} className="text-white" strokeWidth={3} />}</span>
          <span className={`flex-1 ${on ? 'text-slate-700' : 'text-slate-400'}`}>{s.label}</span><span className="text-xs tabular-nums text-slate-400">{counts[s.key] ?? 0}</span></button></li>); })}</ul>
        <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 border-t border-slate-100 pt-3 text-[11px] text-slate-500"><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-red-500" />Quá hạn</span><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-slate-300" />Đã xong</span></div>
      </div>
    </aside>
    {modal && <EventModal draft={modal.draft} event={modal.event} onClose={() => setModal(null)} onSaved={() => { setModal(null); setDetail(null); void load(); }} />}
  </div></EventTipProvider>);
}

function AgendaRow({ e, onPick }: { e: CalEvent; onPick: (e: CalEvent) => void }) {
  const st = evStyle(e), tip = useEventTip();
  return (<li><button type="button" onClick={() => onPick(e)} {...tip(e)} className="flex w-full items-stretch gap-3 rounded-xl p-2 text-left transition hover:bg-slate-50">
    <span className={`w-1 shrink-0 rounded-full ${st.bar}`} /><span className="min-w-0 flex-1"><span className={`block truncate text-[13px] font-semibold text-slate-800 ${st.text}`}>{e.title}</span>
      <span className="block truncate text-xs text-slate-500">{timeLabel(e)}{e.subtitle ? ` · ${e.subtitle}` : ''}</span></span>
    <span className={`h-fit shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${SRC[e.source].soft}`}>{SRC[e.source].label}</span></button></li>);
}

function Detail({ e, onClose, onEdit }: { e: CalEvent; onClose: () => void; onEdit: () => void }) {
  const st = evStyle(e), isEv = e.source === 'event', STATUS = { upcoming: 'Sắp tới', overdue: 'Quá hạn', done: 'Đã hoàn thành' }[e.status];
  const days = daysOf(e);
  return (<div>
    <div className="mb-3 flex items-start gap-2"><span className={`mt-1 h-3 w-3 shrink-0 rounded-full ${st.dot}`} /><h3 className={`flex-1 text-base font-semibold leading-snug text-slate-900 ${st.text}`}>{e.title}</h3>
      <button type="button" onClick={onClose} aria-label="Đóng chi tiết" className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"><Icons.X size={15} /></button></div>
    <dl className="space-y-2 text-[13px] text-slate-600">
      <div className="flex gap-2"><Icons.Clock size={15} className="mt-0.5 shrink-0 text-slate-400" /><dd>{days.length > 1 ? `${fmtVn(days[0])} → ${fmtVn(days[days.length - 1])}` : fmtVn(days[0])} · {timeLabel(e)}</dd></div>
      <div className="flex gap-2"><Icons.Tag size={15} className="mt-0.5 shrink-0 text-slate-400" /><dd>{SRC[e.source].label} · {STATUS}</dd></div>
      {e.subtitle && <div className="flex gap-2"><Icons.Info size={15} className="mt-0.5 shrink-0 text-slate-400" /><dd>{e.subtitle}</dd></div>}
      {e.ownerName && <div className="flex gap-2"><Icons.User size={15} className="mt-0.5 shrink-0 text-slate-400" /><dd>{isEv ? 'Tạo bởi' : 'Phụ trách'}: {e.ownerName}</dd></div>}
      {!!e.meta?.attendees.length && <div className="flex gap-2"><Icons.Users size={15} className="mt-0.5 shrink-0 text-slate-400" /><dd>{e.meta.attendees.map(a => a.name).join(', ')}</dd></div>}
      {e.meta?.note && <div className="flex gap-2"><Icons.StickyNote size={15} className="mt-0.5 shrink-0 text-slate-400" /><dd className="whitespace-pre-wrap">{e.meta.note}</dd></div>}
    </dl>
    <div className="mt-4 flex gap-2">
      {e.href && <Link href={e.href} className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 text-sm font-medium text-white hover:bg-blue-700">Mở chi tiết<Icons.ArrowUpRight size={15} /></Link>}
      {isEv && <button type="button" onClick={onEdit} className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"><Icons.Pencil size={14} />{e.editable ? 'Sửa' : 'Xem'}</button>}</div></div>);
}

function TimeGrid({ days, byDay, today, onPick, onCreate }: { days: string[]; byDay: Map<string, CalEvent[]>; today: string; onPick: (e: CalEvent) => void; onCreate: (d: string, t?: string) => void }) {
  const tip = useEventTip(), scroller = useRef<HTMLDivElement>(null), [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (scroller.current) scroller.current.scrollTop = 7 * HOUR_PX; const t = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(t); }, []);
  const vnNowMin = (() => { const t = vnTime(new Date(now).toISOString()); return Number(t.slice(0, 2)) * 60 + Number(t.slice(3)); })();
  const allDay = days.map(d => (byDay.get(d) ?? []).filter(e => e.allDay || (e.end && vnDateOfIso(e.end) !== vnDateOfIso(e.start) && e.source === 'event')));
  const hasAllDay = allDay.some(l => l.length);
  return (<div>
    <div className={`grid ${days.length === 7 ? 'grid-cols-[56px_repeat(7,minmax(0,1fr))]' : 'grid-cols-[56px_minmax(0,1fr)]'} border-b border-slate-100`}>
      <div />{days.map(d => <button type="button" key={d} onClick={() => onCreate(d)} className="border-l border-slate-100 py-2 text-center hover:bg-slate-50"><div className="text-[11px] font-semibold uppercase text-slate-400">{weekdayLabel(d)}</div>
        <div className={`mx-auto mt-0.5 grid h-8 w-8 place-items-center rounded-full text-sm font-semibold ${d === today ? 'bg-blue-600 text-white' : 'text-slate-800'}`}>{Number(d.slice(8))}</div></button>)}</div>
    {hasAllDay && <div className={`grid ${days.length === 7 ? 'grid-cols-[56px_repeat(7,minmax(0,1fr))]' : 'grid-cols-[56px_minmax(0,1fr)]'} border-b border-slate-100 bg-slate-50/50`}>
      <div className="px-1 py-2 text-right text-[10px] text-slate-400">Cả ngày</div>{allDay.map((l, i) => <div key={days[i]} className="space-y-[3px] border-l border-slate-100 p-1">{l.map(e => <Pill key={e.id} e={e} onPick={onPick} />)}</div>)}</div>}
    <div ref={scroller} className="max-h-[640px] overflow-y-auto">
      <div className={`relative grid ${days.length === 7 ? 'grid-cols-[56px_repeat(7,minmax(0,1fr))]' : 'grid-cols-[56px_minmax(0,1fr)]'}`} style={{ height: 24 * HOUR_PX }}>
        <div className="relative">{Array.from({ length: 24 }, (_, h) => <div key={h} className="absolute right-2 -translate-y-1/2 text-[10px] tabular-nums text-slate-400" style={{ top: h * HOUR_PX }}>{h === 0 ? '' : `${String(h).padStart(2, '0')}:00`}</div>)}</div>
        {days.map(d => { const placed = layoutDay((byDay.get(d) ?? []).filter(e => !allDay.some(l => l.includes(e))), d);
          return (<div key={d} className="relative border-l border-slate-100" onClick={ev => { const r = ev.currentTarget.getBoundingClientRect(), m = Math.max(0, Math.min(23, Math.floor((ev.clientY - r.top) / HOUR_PX))); onCreate(d, `${String(m).padStart(2, '0')}:00`); }}>
            {Array.from({ length: 24 }, (_, h) => <div key={h} className={`absolute inset-x-0 border-t ${h === 0 ? 'border-transparent' : 'border-slate-100'}`} style={{ top: h * HOUR_PX }} />)}
            {d === today && <div className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ top: (vnNowMin / 60) * HOUR_PX }}><i className="-ml-1 h-2 w-2 rounded-full bg-red-500" /><i className="h-px flex-1 bg-red-500" /></div>}
            {placed.map(p => { const st = evStyle(p.e); return (<button type="button" key={p.e.id} onClick={ev => { ev.stopPropagation(); onPick(p.e); }} {...tip(p.e)}
              className={`absolute overflow-hidden rounded-lg border-l-[3px] px-1.5 py-1 text-left text-[11px] leading-tight shadow-sm ring-1 ring-inset transition hover:z-20 hover:shadow-md ${st.chip} ${st.border}`}
              style={{ top: (p.top / 60) * HOUR_PX + 1, height: Math.max(20, (p.height / 60) * HOUR_PX - 2), left: `calc(${(p.col / p.cols) * 100}% + 2px)`, width: `calc(${100 / p.cols}% - 4px)` }}>
              <span className={`block truncate font-semibold ${st.text}`}>{p.e.title}</span><span className="block truncate opacity-70">{timeLabel(p.e)}</span></button>); })}
          </div>); })}
      </div></div></div>);
}
