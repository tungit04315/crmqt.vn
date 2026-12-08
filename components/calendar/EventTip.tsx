'use client';
// Thẻ thông tin hiện khi rê chuột / focus vào một mốc trên Lịch (thay cho tooltip mặc định của trình duyệt).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import * as Icons from 'lucide-react';
import { fmtVn, vnDateOfIso, vnTime, type CalEvent } from '@/lib/calendar-core';
import { KIND_ICON, SRC, evStyle } from './theme';

const W = 300, EST_H = 210, GAP = 8, DELAY = 180;
type Bind = { onMouseEnter: (e: React.MouseEvent<HTMLElement>) => void; onMouseLeave: () => void; onFocus: (e: React.FocusEvent<HTMLElement>) => void; onBlur: () => void };
const Ctx = createContext<(ev: CalEvent) => Bind>(() => ({ onMouseEnter: () => {}, onMouseLeave: () => {}, onFocus: () => {}, onBlur: () => {} }));
export const useEventTip = () => useContext(Ctx);

const STATUS = { upcoming: ['Sắp tới', 'bg-blue-50 text-blue-700'], overdue: ['Quá hạn', 'bg-red-50 text-red-600'], done: ['Đã hoàn thành', 'bg-slate-100 text-slate-500'] } as const;
const EV_TYPE: Record<string, string> = { meeting: 'Cuộc họp', visit: 'Gặp khách hàng', call: 'Cuộc gọi', reminder: 'Nhắc việc', other: 'Khác' };
function when(e: CalEvent) {
  const s = vnDateOfIso(e.start), en = vnDateOfIso(e.end ?? e.start), d = s === en ? fmtVn(s) : `${fmtVn(s)} → ${fmtVn(en)}`;
  return e.allDay ? `${d} · Cả ngày` : `${d} · ${vnTime(e.start)}${e.end ? ` – ${vnTime(e.end)}` : ''}`;
}

export function EventTipProvider({ children }: { children: ReactNode }) {
  const [tip, setTip] = useState<{ e: CalEvent; r: DOMRect } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clear = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };
  const hide = useCallback(() => { clear(); setTip(null); }, []);
  const show = useCallback((e: CalEvent, el: HTMLElement) => { clear(); const r = el.getBoundingClientRect(); timer.current = setTimeout(() => setTip({ e, r }), DELAY); }, []);
  useEffect(() => {
    if (!tip) return;
    const off = () => setTip(null);
    window.addEventListener('scroll', off, true); window.addEventListener('resize', off);
    return () => { window.removeEventListener('scroll', off, true); window.removeEventListener('resize', off); };
  }, [tip]);
  useEffect(() => clear, []);
  const bind = useMemo(() => (e: CalEvent): Bind => ({ onMouseEnter: ev => show(e, ev.currentTarget), onMouseLeave: hide, onFocus: ev => show(e, ev.currentTarget), onBlur: hide }), [show, hide]);
  return (<Ctx.Provider value={bind}>{children}{tip && typeof document !== 'undefined' && createPortal(<Card e={tip.e} r={tip.r} />, document.body)}</Ctx.Provider>);
}

function Card({ e, r }: { e: CalEvent; r: DOMRect }) {
  const st = evStyle(e), src = SRC[e.source], [stLabel, stCls] = STATUS[e.status];
  const Icon = (Icons as unknown as Record<string, Icons.LucideIcon>)[KIND_ICON[e.source] ?? 'CalendarClock'] ?? Icons.CalendarClock;
  const below = r.bottom + GAP + EST_H <= window.innerHeight || r.top < EST_H + GAP;
  const left = Math.max(8, Math.min(window.innerWidth - W - 8, r.left + r.width / 2 - W / 2));
  const style = below ? { left, top: r.bottom + GAP } : { left, top: r.top - GAP, transform: 'translateY(-100%)' };
  const m = e.meta;
  return (<div role="tooltip" style={{ ...style, width: W }} className="pointer-events-none fixed z-[200] overflow-hidden rounded-xl bg-white text-left shadow-[0_12px_32px_-8px_rgba(15,23,42,0.35)] ring-1 ring-slate-200 animate-[tipIn_.12s_ease-out]">
    <style>{'@keyframes tipIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}'}</style>
    <div className={`h-1 ${st.bar}`} />
    <div className="space-y-2.5 p-3.5">
      <div className="flex items-center gap-2"><span className={`grid h-6 w-6 place-items-center rounded-md ${src.soft}`}><Icon size={13} /></span>
        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{src.label}{m ? ` · ${EV_TYPE[m.type] ?? ''}` : ''}</span>
        <span className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-medium ${stCls}`}>{stLabel}</span></div>
      <div className={`text-[14px] font-semibold leading-snug text-slate-900 ${st.text}`}>{e.title}</div>
      {e.subtitle && <div className="text-xs leading-snug text-slate-500">{e.subtitle}</div>}
      <dl className="space-y-1.5 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
        <div className="flex items-start gap-2"><Icons.Clock size={13} className="mt-px shrink-0 text-slate-400" /><dd>{when(e)}</dd></div>
        {e.ownerName && <div className="flex items-start gap-2"><Icons.User size={13} className="mt-px shrink-0 text-slate-400" /><dd>{e.ownerName}</dd></div>}
        {m?.location && <div className="flex items-start gap-2"><Icons.MapPin size={13} className="mt-px shrink-0 text-slate-400" /><dd>{m.location}</dd></div>}
        {m && m.attendees.length > 0 && <div className="flex items-start gap-2"><Icons.Users size={13} className="mt-px shrink-0 text-slate-400" /><dd>{m.attendees.map(a => a.name).join(', ')}</dd></div>}
      </dl>
      <div className="text-[11px] text-slate-400">Nhấn để xem chi tiết</div>
    </div>
  </div>);
}
