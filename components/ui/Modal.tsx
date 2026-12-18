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
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-2 backdrop-blur-sm sm:p-4" role="dialog" aria-modal="true" aria-labelledby={tid}>
      <div ref={panel} tabIndex={-1} className={`spatial-in modal-scroll max-h-[94vh] max-h-[94dvh] w-full rounded-3xl ${hideScroll ? 'modal-noscroll overflow-y-hidden' : 'overflow-y-auto'} border border-slate-200/70 bg-white shadow-2xl shadow-slate-900/20 outline-none ${wide ? 'max-w-2xl' : 'max-w-lg'}`}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white/95 px-4 py-3 backdrop-blur sm:px-6 sm:py-4"><h2 id={tid} className="min-w-0 truncate pr-2 text-base font-bold text-slate-900 sm:text-lg">{title}</h2><button onClick={onClose} aria-label="Đóng" className="shrink-0 rounded-full p-2.5 sm:p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"><X size={18} /></button></div><div className="p-4 sm:p-6">{children}</div>
      </div>
    </div>
  );
}
