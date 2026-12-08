'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, CalendarDays, LayoutDashboard, Loader2, Settings2 } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { CAL_VIEWS, DEFAULT_PREFS, LANDING_PAGES, NOTIFY_KINDS, type CalView, type NotifyKind, type Prefs } from '@/lib/profile-core';
import { canManageUsers } from '@/lib/user-core';
import { panel } from '@/components/ui/kit';
import { Alert, inp } from '@/components/ui/form';
import { notify } from '@/components/ui/notify';

const errText = (e: unknown) => (e instanceof ApiError || e instanceof Error ? e.message : 'Có lỗi xảy ra.');
const lsSet = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* bỏ qua */ } };

function Switch({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (<label className="flex cursor-pointer items-center justify-between gap-4 py-2.5"><span><span className="block text-sm font-medium text-slate-800">{label}</span>{hint && <span className="block text-xs text-slate-500">{hint}</span>}</span>
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? 'bg-blue-600' : 'bg-slate-300'}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} /></button></label>);
}
const Card = ({ icon, title, sub, children }: { icon: React.ReactNode; title: string; sub?: string; children: React.ReactNode }) => (
  <section className={`${panel} p-6`}><h2 className="flex items-center gap-2 text-base font-semibold text-slate-900"><span className="text-blue-600">{icon}</span>{title}</h2>{sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}<div className="mt-3 divide-y divide-slate-100">{children}</div></section>);

export default function PreferencesView() {
  const { profile, refreshProfile } = useAuth();
  const [saved, setSaved] = useState<Prefs | null>(null), [p, setP] = useState<Prefs>(DEFAULT_PREFS), [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const load = useCallback(() => api<{ preferences: Prefs }>('/api/me').then(r => { setSaved(r.preferences); setP(r.preferences); setErr(null); }).catch(e => setErr(errText(e))), []);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  if (err && !saved) return <Alert>{err}</Alert>;
  if (!saved) return <p className="text-sm text-slate-500">Đang tải…</p>;
  const dirty = JSON.stringify(p) !== JSON.stringify(saved);
  const toggleKind = (k: NotifyKind, on: boolean) => setP(x => ({ ...x, notifyOff: on ? x.notifyOff.filter(y => y !== k) : [...x.notifyOff, k] }));
  async function save() {
    setBusy(true); setErr(null);
    try {
      await api('/api/me', { method: 'PATCH', json: { preferences: p } });
      lsSet('cal.view', p.calendarView); lsSet('cal.mine', p.calendarMineOnly ? '1' : '0'); // áp dụng ngay trên máy này
      setSaved(p); await refreshProfile(); notify.success('Đã lưu tùy chọn của bạn.');
    } catch (e) { const m = errText(e); setErr(m); notify.error(m, 'Lưu tùy chọn thất bại'); } finally { setBusy(false); }
  }
  return (<div className="mx-auto max-w-3xl space-y-4">
    <header><h1 className="text-[22px] font-bold tracking-tight text-slate-900">Tùy chọn của tôi</h1><p className="text-sm text-slate-500">Cài đặt riêng cho tài khoản của bạn, không ảnh hưởng người khác.</p></header>
    {err && <Alert>{err}</Alert>}
    <Card icon={<Bell size={17} />} title="Thông báo" sub="Tắt loại nào thì thông báo loại đó không hiện ở chuông và trang Thông báo. Dữ liệu gốc không bị ảnh hưởng.">
      {NOTIFY_KINDS.map(k => <Switch key={k.key} label={k.label} on={!p.notifyOff.includes(k.key)} onChange={v => toggleKind(k.key, v)} />)}
    </Card>
    <Card icon={<CalendarDays size={17} />} title="Lịch" sub="Giá trị mặc định mỗi lần mở trang Thông báo & Lịch (lưu theo tài khoản, dùng được trên mọi máy).">
      <div className="flex items-center justify-between gap-4 py-2.5"><span className="text-sm font-medium text-slate-800">Kiểu xem mặc định</span>
        <select value={p.calendarView} onChange={e => setP(x => ({ ...x, calendarView: e.target.value as CalView }))} className={`${inp} !w-40`}>{CAL_VIEWS.map(v => <option key={v.key} value={v.key}>{v.label}</option>)}</select></div>
      <Switch label="Chỉ hiển thị mốc của tôi" hint="Tắt để xem cả mốc của nhân viên trong phạm vi bạn được xem" on={p.calendarMineOnly} onChange={v => setP(x => ({ ...x, calendarMineOnly: v }))} />
    </Card>
    <Card icon={<LayoutDashboard size={17} />} title="Giao diện & khởi động">
      <div className="flex items-center justify-between gap-4 py-2.5"><span><span className="block text-sm font-medium text-slate-800">Màn hình mở đầu sau khi đăng nhập</span></span>
        <select value={p.landing} onChange={e => setP(x => ({ ...x, landing: e.target.value }))} className={`${inp} !w-48`}>{LANDING_PAGES.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}</select></div>
      <Switch label="Thu gọn menu bên trái" hint="Áp dụng từ lần mở ứng dụng tiếp theo" on={p.sidebarCollapsed} onChange={v => setP(x => ({ ...x, sidebarCollapsed: v }))} />
    </Card>
    {profile && canManageUsers(profile.role) && <Link href="/settings" className={`${panel} flex items-center gap-3 p-4 text-sm text-slate-700 transition hover:shadow-md`}><Settings2 size={18} className="text-slate-400" />
      <span><b className="block text-slate-900">Cài đặt hệ thống</b>Công ty, phòng ban, người dùng, cấu hình công việc dành cho quản trị.</span></Link>}
    <div className="sticky bottom-3 flex items-center justify-end gap-2 rounded-2xl bg-white/90 p-3 shadow-lg ring-1 ring-slate-200 backdrop-blur">
      {dirty && <span className="mr-auto text-xs text-amber-600">Có thay đổi chưa lưu</span>}
      <button type="button" disabled={!dirty || busy} onClick={() => setP(saved)} className="h-10 rounded-md border border-slate-200 px-4 text-sm disabled:opacity-50">Hoàn tác</button>
      <button type="button" disabled={!dirty || busy} onClick={() => void save()} className="inline-flex h-10 items-center gap-2 rounded-md bg-blue-600 px-5 text-sm font-medium text-white disabled:opacity-50">{busy && <Loader2 size={15} className="animate-spin" />}Lưu tùy chọn</button>
    </div>
  </div>);
}
