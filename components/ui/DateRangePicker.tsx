'use client';
// Lịch chọn khoảng ngày: cột "chọn nhanh" (kỳ có sẵn) + lịch tháng, bấm 2 lần để chọn Từ ngày → Đến ngày. Ngày theo giờ Việt Nam, dạng YYYY-MM-DD.
import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { PERIOD_KEYS, PERIOD_LABEL, resolveRange, type Range } from '@/lib/reports/period';
import { WEEK, fmtDay, monthGrid, monthOf, rangeOf, shiftMonth, type PeriodValue } from '@/lib/reports/calendar';
import { focusRing } from './kit';

export type { PeriodValue };
const PRESETS = PERIOD_KEYS.filter(k => k !== 'custom');
/** onClear + allLabel: thêm lựa chọn "không giới hạn thời gian" ở đầu cột chọn nhanh; cleared=true thì nút hiển thị allLabel */
export default function DateRangePicker({ value, onChange, nowMs, className = '', onClear, cleared, allLabel = 'Mọi thời gian' }: { value: PeriodValue; onChange: (v: PeriodValue) => void; nowMs: number; className?: string; onClear?: () => void; cleared?: boolean; allLabel?: string }) {
  const range = useMemo(() => rangeOf(value, nowMs), [value, nowMs]);
  const [open, setOpen] = useState(false), [a, setA] = useState<string | null>(null), [b, setB] = useState<string | null>(null), [hover, setHover] = useState<string | null>(null), [view, setView] = useState(monthOf(range.from));
  const box = useRef<HTMLDivElement>(null);
  const today = useMemo(() => resolveRange('today', nowMs) as Range, [nowMs]).from;
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', down); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [open]);
  const toggle = () => { if (!open) { setA(range.from); setB(range.to); setHover(null); setView(monthOf(range.from)); } setOpen(o => !o); };
  const pick = (d: string) => {
    if (!a || b) { setA(d); setB(null); return; } // bắt đầu chọn mới
    if (d < a) { setB(a); setA(d); } else setB(d);
  };
  const lo = a && (b ?? hover ?? a), hi = a && b ? b : hover && a ? (hover < a ? a : hover) : a;
  const from = a && lo ? (lo < a ? lo : a) : null, to = a && hi ? (hi > a ? hi : a) : null;
  const inSel = (d: string) => !!from && !!to && d >= from && d <= to;
  const tooLong = !!(a && b) && (Date.parse(b) - Date.parse(a)) / 86_400_000 > 1100;
  const apply = () => { if (a && b && !tooLong) { onChange({ period: 'custom', from: a, to: b }); setOpen(false); } };
  const label = cleared ? allLabel : value.period === 'custom' ? 'Tùy chọn' : PERIOD_LABEL[value.period];
  const sameDay = range.from === range.to;
  const month = (m: string) => (
    <div className="w-[15.5rem]">
      <div className="mb-1 text-center text-sm font-semibold text-slate-800">Tháng {Number(m.slice(5, 7))}, {m.slice(0, 4)}</div>
      <div className="grid grid-cols-7 text-center text-[11px] text-slate-400">{WEEK.map(w => <span key={w} className="py-1">{w}</span>)}</div>
      <div className="grid grid-cols-7">{monthGrid(m).map((d, i) => {
        if (!d) return <span key={i} />;
        const edge = d === from || d === to, mid = inSel(d) && !edge;
        return (
          <button key={d} type="button" onClick={() => pick(d)} onMouseEnter={() => setHover(d)} aria-label={fmtDay(d)} aria-pressed={edge}
            className={`relative h-8 text-xs ${focusRing} ${mid ? 'bg-blue-50 text-blue-700' : ''} ${edge ? 'rounded-md bg-blue-600 font-semibold text-white' : mid ? '' : 'rounded-md text-slate-700 hover:bg-slate-100'} ${d === today && !edge ? 'font-bold text-blue-600' : ''}`}>{Number(d.slice(8))}</button>);
      })}</div>
    </div>);
  return (
    <div ref={box} className={`relative ${className}`}>
      <button type="button" onClick={toggle} aria-haspopup="dialog" aria-expanded={open}
        className={`inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 shadow-sm hover:bg-slate-50 ${focusRing}`}>
        <CalendarDays size={16} className="text-blue-600" />
        <span className="font-medium">{label}</span>{!cleared && <span className="hidden text-slate-500 sm:inline">· {sameDay ? fmtDay(range.from) : `${fmtDay(range.from)} – ${fmtDay(range.to)}`}</span>}
      </button>
      {open && (
        <div role="dialog" aria-label="Chọn khoảng thời gian" className="fixed inset-x-2 z-40 mt-2 max-h-[80dvh] overflow-y-auto rounded-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:max-w-[calc(100vw-2rem)] border border-slate-200 bg-white p-3 shadow-xl">
          <div className="flex flex-col gap-3 md:flex-row">
            <ul className="flex flex-wrap gap-1 md:w-40 md:flex-col md:border-r md:border-slate-100 md:pr-3">{onClear && <li><button type="button" onClick={() => { onClear(); setOpen(false); }}
                className={`w-full rounded-lg px-2.5 py-1.5 text-left text-xs ${focusRing} ${cleared ? 'bg-blue-600 font-semibold text-white' : 'text-slate-700 hover:bg-slate-100'}`}>{allLabel}</button></li>}{PRESETS.map(k => (
              <li key={k}><button type="button" onClick={() => { onChange({ period: k }); setOpen(false); }}
                className={`w-full rounded-lg px-2.5 py-1.5 text-left text-xs ${focusRing} ${!cleared && value.period === k ? 'bg-blue-600 font-semibold text-white' : 'text-slate-700 hover:bg-slate-100'}`}>{PERIOD_LABEL[k]}</button></li>))}</ul>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <button type="button" aria-label="Tháng trước" onClick={() => setView(v => shiftMonth(v, -1))} className={`grid h-7 w-7 place-items-center rounded-md hover:bg-slate-100 ${focusRing}`}><ChevronLeft size={16} /></button>
                <button type="button" aria-label="Tháng sau" onClick={() => setView(v => shiftMonth(v, 1))} className={`grid h-7 w-7 place-items-center rounded-md hover:bg-slate-100 ${focusRing}`}><ChevronRight size={16} /></button>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row" onMouseLeave={() => setHover(null)}>{month(view)}<div className="hidden sm:block">{month(shiftMonth(view, 1))}</div></div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                <span className="text-xs text-slate-500">{tooLong ? 'Tối đa 3 năm' : a && b ? `${fmtDay(a)} – ${fmtDay(b)}` : a ? `Từ ${fmtDay(a)} — chọn ngày kết thúc` : 'Chọn ngày bắt đầu'}</span>
                <span className="flex gap-2">
                  <button type="button" onClick={() => { setA(null); setB(null); }} className={`h-8 shrink-0 whitespace-nowrap rounded-lg px-3 text-xs text-slate-600 hover:bg-slate-100 ${focusRing}`}>Xóa chọn</button>
                  <button type="button" disabled={!(a && b) || tooLong} onClick={apply} className={`h-8 shrink-0 whitespace-nowrap rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40 ${focusRing}`}>Áp dụng</button>
                </span>
              </div>
            </div>
          </div>
        </div>)}
    </div>);
}
