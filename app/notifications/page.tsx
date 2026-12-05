'use client';
// Thông báo & Lịch: Lịch tổng hợp (mặc định) và Trung tâm thông báo. Tab lưu trên địa chỉ (?tab=notifications) để chuông mở thẳng đúng tab.
import { useEffect, useState } from 'react';
import * as Icons from 'lucide-react';
import CalendarView from '@/components/calendar/CalendarView';
import NotificationsPanel from '@/components/calendar/NotificationsPanel';
import { useNotifications } from '@/components/calendar/useNotifications';

type Tab = 'calendar' | 'notifications';
export default function Page() {
  const [tab, setTab] = useState<Tab>('calendar');
  const { unread } = useNotifications(1);
  useEffect(() => { const t = setTimeout(() => { if (new URLSearchParams(window.location.search).get('tab') === 'notifications') setTab('notifications'); }, 0); return () => clearTimeout(t); }, []);
  const pick = (t: Tab) => { setTab(t); try { window.history.replaceState(null, '', t === 'calendar' ? '/notifications' : '/notifications?tab=notifications'); } catch { /* bỏ qua */ } };
  const T: { key: Tab; label: string; icon: typeof Icons.Bell }[] = [{ key: 'calendar', label: 'Lịch', icon: Icons.CalendarDays }, { key: 'notifications', label: 'Thông báo', icon: Icons.Bell }];
  return (<div className="space-y-4">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-bold tracking-tight text-slate-900">Thông báo &amp; Lịch</h1>
      <p className="text-sm text-slate-500">Mọi mốc thời hạn của công việc, hợp đồng, công nợ, báo giá, cơ hội, chăm sóc khách hàng và lịch hẹn của bạn — trong một nơi.</p></div>
      <div className="flex gap-1 rounded-xl bg-white p-1 shadow-sm ring-1 ring-slate-200" role="tablist">{T.map(x => <button key={x.key} role="tab" aria-selected={tab === x.key} onClick={() => pick(x.key)}
        className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${tab === x.key ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'}`}><x.icon size={16} />{x.label}
        {x.key === 'notifications' && unread > 0 && <span className={`rounded-full px-1.5 text-[10px] font-semibold leading-[18px] ${tab === x.key ? 'bg-white/25 text-white' : 'bg-red-500 text-white'}`}>{unread > 99 ? '99+' : unread}</span>}</button>)}</div></div>
    {tab === 'calendar' ? <CalendarView /> : <NotificationsPanel />}
  </div>);
}
