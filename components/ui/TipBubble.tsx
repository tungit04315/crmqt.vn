import type { ReactNode } from 'react';

/** Bong bóng gợi ý hiện khi rê chuột / focus vào phần tử cha. Phần tử cha cần có className "group/tip relative". Thay cho thuộc tính title mặc định của trình duyệt. */
export default function TipBubble({ children, side = 'bottom', className = '' }: { children: ReactNode; side?: 'bottom' | 'left'; className?: string }) {
  const pos = side === 'left' ? 'right-full top-1/2 mr-2 -translate-y-1/2' : 'left-0 top-full mt-2';
  return (<span role="tooltip" className={`pointer-events-none absolute z-50 w-max max-w-[240px] rounded-lg bg-slate-900 px-2.5 py-1.5 text-left text-[11px] font-normal leading-snug text-white opacity-0 shadow-lg transition-opacity duration-150 group-hover/tip:opacity-100 group-focus-visible/tip:opacity-100 group-focus-within/tip:opacity-100 ${pos} ${className}`}>{children}</span>);
}
