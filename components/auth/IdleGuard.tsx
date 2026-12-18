'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { idleMinutes, idleState, WARN_SECONDS, type IdleState } from '@/lib/idle-core';

const KEY = 'crm:lastActive', FLAG = 'crm:idleLogout';
const MINUTES = idleMinutes(process.env.NEXT_PUBLIC_IDLE_MINUTES);
const read = () => { try { return Number(localStorage.getItem(KEY)) || 0; } catch { return 0; } };
const write = (t: number) => { try { localStorage.setItem(KEY, String(t)); } catch { /* bỏ qua */ } };

/** Tự đăng xuất khi không thao tác (mặc định 30 phút, đổi bằng NEXT_PUBLIC_IDLE_MINUTES). Hoạt động ở tab nào cũng tính cho mọi tab; 60 giây cuối có hộp thoại đếm ngược 3D. */
export default function IdleGuard() {
  const { status, logout } = useAuth(), router = useRouter(); const [st, setSt] = useState<IdleState>({ phase: 'active' });
  const last = useRef(0), warning = useRef(false), done = useRef(false);
  const lo = useRef(logout), rt = useRef(router); useEffect(() => { lo.current = logout; rt.current = router; });
  const out = useCallback(async () => { if (done.current) return; done.current = true; try { sessionStorage.setItem(FLAG, '1'); } catch { /* bỏ qua */ } try { await lo.current(); } finally { rt.current.replace('/login'); } }, []);
  const touch = useCallback(() => { const t = Date.now(); last.current = t; write(t); setSt({ phase: 'active' }); warning.current = false; }, []);

  useEffect(() => {
    if (status !== 'authenticated') { done.current = false; return; }
    touch(); let lastWrite = 0;
    const act = () => { if (warning.current) return; const t = Date.now(); last.current = t; if (t - lastWrite > 1500) { lastWrite = t; write(t); } }; // đang cảnh báo: chỉ nút “Tiếp tục” mới tính
    const evs = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const; evs.forEach(e => window.addEventListener(e, act, { passive: true, capture: true }));
    const tick = () => { const l = Math.max(last.current, read()), s = idleState(Date.now(), l, MINUTES); warning.current = s.phase === 'warn'; if (s.phase === 'expired') { out(); return; } setSt(p => (p.phase === s.phase && (s.phase !== 'warn' || (p as { remaining?: number }).remaining === s.remaining) ? p : s)); };
    const id = setInterval(tick, 1000); document.addEventListener('visibilitychange', tick); tick();
    return () => { evs.forEach(e => window.removeEventListener(e, act, { capture: true })); clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [status, touch, out]);

  if (status !== 'authenticated' || st.phase !== 'warn') return null;
  const s = st.remaining, p = Math.max(0, Math.min(1, s / WARN_SECONDS)), R = 54, C = 2 * Math.PI * R;
  return (<div role="alertdialog" aria-modal="true" aria-labelledby="idle-t" className="fixed inset-0 z-[100] grid place-items-center bg-slate-900/45 p-4 backdrop-blur-sm">
    <div className="idle-card w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl sm:p-7">
      <div className="mx-auto mb-1 flex w-fit items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700"><ShieldAlert size={14} />Phiên sắp hết hạn</div>
      <div className="idle-stage relative mx-auto my-4 h-36 w-36">
        <svg viewBox="0 0 128 128" className="absolute inset-0 -rotate-90" aria-hidden="true"><circle cx="64" cy="64" r={R} fill="none" stroke="#e2e8f0" strokeWidth="8" />
          <circle cx="64" cy="64" r={R} fill="none" stroke={s <= 10 ? '#ef4444' : '#2563eb'} strokeWidth="8" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - p)} style={{ transition: 'stroke-dashoffset 1s linear, stroke .3s' }} /></svg>
        <div className="absolute inset-0 grid place-items-center"><div className="idle-plate"><span key={s} className={`idle-flip block text-5xl font-extrabold tabular-nums ${s <= 10 ? 'text-red-500' : 'text-[#0b1f4d]'}`}>{s}</span></div></div></div>
      <h2 id="idle-t" className="text-lg font-bold text-slate-900">Bạn vẫn đang ở đây chứ?</h2>
      <p className="mt-1 text-sm text-slate-600">Do không thao tác trong một thời gian, hệ thống sẽ tự đăng xuất sau <b>{s} giây</b> để bảo vệ dữ liệu.</p>
      <p className="mt-1 text-[11px] text-slate-400">Thời gian chờ đang áp dụng: {MINUTES} phút</p>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row-reverse">
        <button type="button" autoFocus onClick={touch} className="inline-flex min-h-[52px] w-full items-center justify-center rounded-xl bg-blue-600 px-4 text-base font-semibold text-white shadow-lg shadow-blue-600/30 transition active:scale-[0.98] active:bg-blue-700 hover:bg-blue-700 sm:flex-1">Tiếp tục làm việc</button>
        <button type="button" onClick={out} className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-[15px] font-medium text-slate-600 transition active:scale-[0.98] active:bg-slate-100 hover:bg-slate-50 sm:flex-1"><LogOut size={17} />Đăng xuất ngay</button></div></div></div>);
}
