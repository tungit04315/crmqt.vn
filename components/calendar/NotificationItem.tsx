'use client';
import TipBubble from '@/components/ui/TipBubble';
import Link from 'next/link';
import * as Icons from 'lucide-react';
import { vnDate, fmtVn, vnTime } from '@/lib/calendar-core';
import { KIND_ICON, LEVEL } from './theme';
import type { NotificationDto } from './useNotifications';

const ic = (name: string) => (Icons as unknown as Record<string, Icons.LucideIcon>)[name] ?? Icons.Bell;
/** Mốc "x phút/giờ/ngày trước" hoặc ngày giờ cụ thể; thông báo theo ngày (00:00Z) chỉ hiện ngày. */
export function when(at: string, nowMs = Date.now()) {
  const ms = Date.parse(at); if (Number.isNaN(ms)) return '';
  const dateOnly = at.endsWith('T00:00:00.000Z'), d = vnDate(ms), today = vnDate(nowMs);
  if (dateOnly) return d === today ? 'Hôm nay' : fmtVn(d);
  const diff = nowMs - ms;
  if (diff >= 0 && diff < 3600_000) return `${Math.max(1, Math.round(diff / 60000))} phút trước`;
  if (diff >= 0 && diff < 86400_000 && d === today) return `${Math.round(diff / 3600_000)} giờ trước`;
  return `${vnTime(at)} ${fmtVn(d)}`;
}
export default function NotificationItem({ n, onOpen, onDismiss, compact = false }: { n: NotificationDto; onOpen: () => void; onDismiss?: () => void; compact?: boolean }) {
  const Kind = ic(KIND_ICON[n.kind] ?? 'Bell'), L = LEVEL[n.level];
  const body = (<>
    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${L.wrap}`}><Kind size={17} /></span>
    <span className="min-w-0 flex-1">
      <span className="flex items-center gap-2"><span className={`truncate text-[13px] ${n.read ? 'font-medium text-slate-600' : 'font-semibold text-slate-900'}`}>{n.title}</span>
        {!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-blue-600" aria-label="Chưa đọc" />}</span>
      <span className={`mt-0.5 block text-xs leading-snug text-slate-500 ${compact ? 'line-clamp-2' : ''}`}>{n.body}</span>
      <span className="mt-1 block text-[11px] text-slate-400">{when(n.at)}</span>
    </span></>);
  const cls = 'flex flex-1 items-start gap-3 text-left';
  return (<li className={`group flex items-start gap-1 rounded-xl px-3 py-2.5 transition hover:bg-slate-50 ${n.read ? '' : 'bg-blue-50/40'}`}>
    {n.href ? <Link href={n.href} onClick={onOpen} className={cls}>{body}</Link> : <button type="button" onClick={onOpen} className={cls}>{body}</button>}
    {onDismiss && <button type="button" onClick={onDismiss} aria-label="Ẩn thông báo" className="group/tip relative mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-lg text-slate-300 opacity-0 transition hover:bg-slate-100 hover:text-slate-600 focus-visible:opacity-100 group-hover:opacity-100"><Icons.X size={14} /><TipBubble side="left">Ẩn thông báo</TipBubble></button>}
  </li>);
}
