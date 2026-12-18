'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import * as Icons from 'lucide-react';
import NotificationItem from './NotificationItem';
import { useNotifications } from './useNotifications';

export default function NotificationBell() {
  const [open, setOpen] = useState(false), ref = useRef<HTMLDivElement>(null);
  const { items, unread, loading, error, act, reload } = useNotifications(8);
  useEffect(() => {
    if (!open) return; void reload();
    const down = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); }, key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', down); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [open, reload]);
  return (<div className="relative" ref={ref}>
    <button type="button" onClick={() => setOpen(o => !o)} aria-label={`Thông báo${unread ? `, ${unread} chưa đọc` : ''}`} aria-haspopup="dialog" aria-expanded={open} className="relative grid h-9 w-9 place-items-center rounded-lg text-slate-600 transition hover:bg-slate-100">
      <Icons.Bell size={20} />{unread > 0 && <span className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-red-500 px-1 text-center text-[10px] font-semibold leading-[18px] text-white">{unread > 99 ? '99+' : unread}</span>}</button>
    {open && <div role="dialog" aria-label="Thông báo" className="fixed inset-x-2 top-[3.75rem] z-40 overflow-hidden sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-96 rounded-2xl border border-slate-200 bg-white shadow-xl">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3"><b className="text-sm text-slate-900">Thông báo</b>
        <button type="button" disabled={!unread} onClick={() => void act({ action: 'read', all: true })} className="text-xs font-medium text-blue-600 disabled:text-slate-300">Đánh dấu đã đọc tất cả</button></div>
      <ul className="max-h-[420px] overflow-y-auto p-1.5">
        {items.map(n => <NotificationItem key={n.id} n={n} compact onOpen={() => { setOpen(false); if (!n.read) void act({ action: 'read', ids: [n.id] }); }} />)}
        {loading && !items.length && <li className="p-6 text-center text-sm text-slate-400">Đang tải…</li>}
        {error && <li className="p-6 text-center text-sm text-red-500">Không tải được thông báo.</li>}
        {!loading && !error && !items.length && <li className="flex flex-col items-center gap-2 p-8 text-center text-sm text-slate-400"><Icons.BellOff size={26} />Bạn đã xem hết thông báo.</li>}
      </ul>
      <Link href="/notifications?tab=notifications" onClick={() => setOpen(false)} className="block border-t border-slate-100 px-4 py-2.5 text-center text-xs font-medium text-blue-600 hover:bg-slate-50">Xem tất cả thông báo</Link>
    </div>}
  </div>);
}
