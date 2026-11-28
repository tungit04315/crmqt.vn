'use client';
import { useEffect, useRef } from 'react';

/**
 * Hiệu ứng nghiêng 3D kiểu VisionOS: thẻ nghiêng theo vị trí con trỏ trên màn hình và có vệt sáng đi theo con trỏ.
 * Tự tắt trên thiết bị cảm ứng và khi người dùng bật "giảm chuyển động". Chỉ dùng cho popup thông báo/xác nhận, không dùng cho biểu mẫu.
 * Cần kết hợp lớp CSS `spatial-tilt` (đọc các biến --rx --ry) và `spatial-glass` (đọc --mx --my) trong globals.css.
 */
export function useTilt(max = 7) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    const move = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        el.style.setProperty('--ry', `${((e.clientX / window.innerWidth - 0.5) * 2 * max).toFixed(2)}deg`);
        el.style.setProperty('--rx', `${(-(e.clientY / window.innerHeight - 0.5) * 2 * max).toFixed(2)}deg`);
        el.style.setProperty('--mx', `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
        el.style.setProperty('--my', `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
      });
    };
    window.addEventListener('pointermove', move);
    return () => { window.removeEventListener('pointermove', move); cancelAnimationFrame(raf); };
  }, [max]);
  return ref;
}
