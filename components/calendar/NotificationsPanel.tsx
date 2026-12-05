'use client';
import { useMemo, useState } from 'react';
import * as Icons from 'lucide-react';
import { fmtVn, vnDate, addDays } from '@/lib/calendar-core';
import { panel } from '@/components/ui/kit';
import NotificationItem from './NotificationItem';
import { useNotifications } from './useNotifications';
import { LEVEL } from './theme';
import type { NotifLevel } from '@/lib/calendar-core';

const LEVELS: (NotifLevel | 'all')[] = ['all', 'danger', 'warning', 'info'];
export default function NotificationsPanel() {
  const { items, unread, loading, error, syncError, act, reload } = useNotifications(200);
  const [only, setOnly] = useState(false), [lv, setLv] = useState<NotifLevel | 'all'>('all'), [spin, setSpin] = useState(false);
  const shown = items.filter(n => (!only || !n.read) && (lv === 'all' || n.level === lv));
  const groups = useMemo(() => {
    const today = vnDate(Date.now()), yest = addDays(today, -1), m = new Map<string, typeof shown>();
    for (const n of shown) { const d = n.at.endsWith('T00:00:00.000Z') ? n.at.slice(0, 10) : vnDate(Date.parse(n.at)); const k = d > today ? 'Sắp tới' : d === today ? 'Hôm nay' : d === yest ? 'Hôm qua' : fmtVn(d); m.set(k, [...(m.get(k) ?? []), n]); }
    return [...m];
  }, [shown]);
  const refresh = async () => { setSpin(true); try { await reload(true); } finally { setSpin(false); } };
  return (<div className={`${panel} mx-auto max-w-3xl overflow-hidden`}>
    <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-4">
      <div className="flex gap-1 rounded-xl bg-slate-100 p-1" role="tablist">
        {LEVELS.map(l => <button key={l} role="tab" aria-selected={lv === l} onClick={() => setLv(l)} className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${lv === l ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>{l === 'all' ? 'Tất cả' : LEVEL[l].label}</button>)}</div>
      <label className="ml-1 flex cursor-pointer items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={only} onChange={e => setOnly(e.target.checked)} className="h-4 w-4 rounded border-slate-300" />Chỉ chưa đọc{unread ? ` (${unread})` : ''}</label>
      <div className="ml-auto flex gap-2">
        <button type="button" onClick={refresh} disabled={spin} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"><Icons.RefreshCw size={14} className={spin ? 'animate-spin' : ''} />Làm mới</button>
        <button type="button" onClick={() => void act({ action: 'read', all: true })} disabled={!unread} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-medium text-white hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400"><Icons.CheckCheck size={14} />Đọc tất cả</button></div></div>
    {(error || syncError) && <p role="alert" className="m-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">{error ? 'Không tải được thông báo. Vui lòng thử lại.' : 'Chưa cập nhật được thông báo mới nhất — đang hiển thị dữ liệu đã lưu.'}</p>}
    <div className="p-2">
      {groups.map(([day, list]) => (<section key={day} className="mb-1"><h3 className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{day}</h3>
        <ul>{list.map(n => <NotificationItem key={n.id} n={n} onOpen={() => { if (!n.read) void act({ action: 'read', ids: [n.id] }); }} onDismiss={() => void act({ action: 'dismiss', ids: [n.id] })} />)}</ul></section>))}
      {loading && !items.length && <div className="space-y-2 p-3">{[0, 1, 2].map(i => <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100" />)}</div>}
      {!loading && !shown.length && <div className="flex flex-col items-center gap-2 py-14 text-center text-sm text-slate-400"><Icons.BellRing size={30} /><p>{items.length ? 'Không có thông báo phù hợp bộ lọc.' : 'Chưa có thông báo nào. Hệ thống sẽ nhắc bạn về công việc, hợp đồng, công nợ, báo giá… sắp đến hạn.'}</p></div>}
    </div></div>);
}
