'use client';
// Chặn điều hướng tới trang CHƯA phát triển: thay vì văng sang trang 404, hiện popup "Tính năng đang phát triển" và giữ nguyên trang hiện tại.
// Bắt mọi liên kết nội bộ (menu, nút, thẻ…) ở pha capture, trước khi Next.js xử lý. Danh sách trang đã có: lib/routes-manifest.ts (tự sinh).
import { useEffect, useState } from 'react';
import { Construction, X } from 'lucide-react';
import { ROUTE_PATTERNS } from '@/lib/routes-manifest';
import { routeExists } from '@/lib/route-match';

export default function ComingSoonGuard() {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      let u: URL; try { u = new URL(a.href, window.location.href); } catch { return; }
      if (u.origin !== window.location.origin || /^\/(api|_next)\b/.test(u.pathname)) return;
      if (routeExists(u.pathname, ROUTE_PATTERNS)) return;
      e.preventDefault(); e.stopPropagation();
      const label = (a.getAttribute('aria-label') || a.textContent || '').replace(/\s+/g, ' ').trim();
      setName(label && label.length <= 60 ? label : u.pathname);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);
  useEffect(() => { if (!name) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setName(null); }; document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k); }, [name]);
  if (name === null) return null;
  return (<div className="fixed inset-0 z-[100] grid place-items-center bg-slate-900/45 p-4 backdrop-blur-[2px]" onMouseDown={e => { if (e.target === e.currentTarget) setName(null); }}>
    <div role="dialog" aria-modal="true" aria-labelledby="soon-title" className="relative w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl">
      <button type="button" onClick={() => setName(null)} aria-label="Đóng" className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"><X size={16} /></button>
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-amber-50 text-amber-500"><Construction size={28} /></span>
      <h2 id="soon-title" className="mt-4 text-lg font-semibold text-slate-900">Tính năng đang phát triển</h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-500">{name.startsWith('/') ? 'Tính năng này' : <>Tính năng <b className="text-slate-700">“{name}”</b></>} đang được phát triển và sẽ sớm ra mắt. Bạn vui lòng tiếp tục sử dụng các chức năng khác nhé.</p>
      <button type="button" autoFocus onClick={() => setName(null)} className="mt-5 h-10 w-full rounded-lg bg-blue-600 text-sm font-medium text-white hover:bg-blue-700">Đã hiểu</button>
    </div></div>);
}
