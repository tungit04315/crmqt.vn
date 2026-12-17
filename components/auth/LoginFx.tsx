'use client';
import { useEffect, useRef, useState } from 'react';

const canMove = () => typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches;

/** Nghiêng 3D theo chuột (tối đa ~6°) + ánh sáng quét; lắng nghe trên toàn khung hero chứa nó. Không hiệu lực trên cảm ứng hoặc khi bật "giảm chuyển động". */
export function Tilt3D({ children, max = 6, className = '' }: { children: React.ReactNode; max?: number; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current, host = el?.closest('section'); if (!el || !host || !canMove()) return; let raf = 0;
    const move = (e: PointerEvent) => {
      const r = host.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5; cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => { el.style.setProperty('--ry', `${(x * max * 2).toFixed(2)}deg`); el.style.setProperty('--rx', `${(-y * max * 2).toFixed(2)}deg`); el.style.setProperty('--gx', `${((x + 0.5) * 100).toFixed(0)}%`); el.style.setProperty('--gy', `${((y + 0.5) * 100).toFixed(0)}%`); });
    };
    const leave = () => { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); };
    host.addEventListener('pointermove', move); host.addEventListener('pointerleave', leave);
    return () => { host.removeEventListener('pointermove', move); host.removeEventListener('pointerleave', leave); cancelAnimationFrame(raf); };
  }, [max]);
  return <div className="lg3-float"><div ref={box} className={`lg3-tilt ${className}`}>{children}<div className="lg3-glare" aria-hidden="true" /></div></div>;
}

/** Đếm số tăng dần khi vào trang (SSR hiện sẵn giá trị cuối; tắt khi "giảm chuyển động"). */
export function CountUp({ to, decimals = 0, locale = 'vi-VN', ms = 1400 }: { to: number; decimals?: number; locale?: string; ms?: number }) {
  const fmt = (n: number) => n.toLocaleString(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  const [v, setV] = useState(to);
  useEffect(() => {
    if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; let raf = 0, t0 = 0;
    const step = (t: number) => { if (!t0) t0 = t; const p = Math.min(1, (t - t0) / ms); setV(to * (1 - Math.pow(1 - p, 3))); if (p < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return <>{fmt(v)}</>;
}

/** Thẻ form đăng nhập: nổi lên khi vào trang, nghiêng rất nhẹ (≤3°) theo chuột và đổ bóng động. Tạm dừng nghiêng khi đang gõ (focus trong thẻ) để không gây khó chịu. */
export function Card3D({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current, host = el?.closest('section'); if (!el || !host || !canMove()) return; let raf = 0;
    const reset = () => { el.style.setProperty('--cx', '0deg'); el.style.setProperty('--cy', '0deg'); el.style.setProperty('--sx', '0px'); el.style.setProperty('--sy', '10px'); };
    const move = (e: PointerEvent) => {
      if (el.contains(document.activeElement) && document.activeElement !== el) { reset(); return; }
      const r = el.getBoundingClientRect(), x = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (window.innerWidth / 2))), y = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (window.innerHeight / 2)));
      cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { el.style.setProperty('--cy', `${(x * 3).toFixed(2)}deg`); el.style.setProperty('--cx', `${(-y * 3).toFixed(2)}deg`); el.style.setProperty('--sx', `${(-x * 14).toFixed(1)}px`); el.style.setProperty('--sy', `${(10 - y * 8).toFixed(1)}px`); });
    };
    host.addEventListener('pointermove', move); host.addEventListener('pointerleave', reset);
    return () => { host.removeEventListener('pointermove', move); host.removeEventListener('pointerleave', reset); cancelAnimationFrame(raf); };
  }, []);
  return <div ref={box} className={`lg3-card ${className}`}>{children}</div>;
}
