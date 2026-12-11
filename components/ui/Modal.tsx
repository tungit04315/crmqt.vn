'use client';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * Hộp thoại dùng chung. Giao diện kính mờ sáng (nền sau tối + làm mờ) để biểu mẫu bên trong giữ nguyên chữ tối, đọc rõ.
 * Có: đóng bằng Esc, khóa cuộn nền, giữ focus trong hộp thoại, trả focus về nút đã mở. Không dùng hiệu ứng nghiêng 3D để không cản nhập liệu.
 */
export function Modal({ title, onClose, children, wide, hideScroll }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; hideScroll?: boolean }) {
  const panel = useRef<HTMLDivElement>(null), closeRef = useRef(onClose), tid = useId();
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    const el = panel.current, prev = document.activeElement as HTMLElement | null, keep = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    (el?.querySelector<HTMLElement>('input:not([type=hidden]),select,textarea') ?? el)?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); closeRef.current(); return; }
      if (e.key !== 'Tab' || !el) return;
      const f = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(x => x.offsetParent !== null);
      if (!f.length) { e.preventDefault(); return; }
      const a = document.activeElement;
      if (e.shiftKey && (a === f[0] || a === el)) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = keep; prev?.focus?.(); };
  }, []);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby={tid}>
      <div ref={panel} tabIndex={-1} className={`spatial-in modal-scroll max-h-[92vh] w-full rounded-3xl ${hideScroll ? 'modal-noscroll overflow-y-hidden' : 'overflow-y-auto'} border border-white/60 bg-white/85 p-6 shadow-2xl outline-none backdrop-blur-2xl ${wide ? 'max-w-2xl' : 'max-w-lg'}`}>
        <div className="mb-4 flex items-center justify-between"><h2 id={tid} className="text-lg font-bold">{title}</h2><button onClick={onClose} aria-label="Đóng" className="rounded-full p-1.5 text-slate-500 transition hover:bg-slate-900/5 hover:text-slate-800"><X size={18} /></button></div>{children}
      </div>
    </div>
  );
}
