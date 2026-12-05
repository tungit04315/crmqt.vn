// Bảng màu/nhãn dùng chung cho Lịch & Thông báo. Chuỗi class viết đầy đủ để Tailwind nhận diện.
import type { CalEvent, CalSource, NotifLevel } from '@/lib/calendar-core';

export const SRC: Record<CalSource, { label: string; dot: string; chip: string; bar: string; border: string; soft: string }> = {
  event: { label: 'Lịch cá nhân', dot: 'bg-indigo-500', chip: 'bg-indigo-50 text-indigo-800 ring-indigo-200', bar: 'bg-indigo-500', border: 'border-indigo-500', soft: 'bg-indigo-50 text-indigo-700' },
  task: { label: 'Công việc', dot: 'bg-blue-500', chip: 'bg-blue-50 text-blue-800 ring-blue-200', bar: 'bg-blue-500', border: 'border-blue-500', soft: 'bg-blue-50 text-blue-700' },
  contract: { label: 'Hợp đồng', dot: 'bg-violet-500', chip: 'bg-violet-50 text-violet-800 ring-violet-200', bar: 'bg-violet-500', border: 'border-violet-500', soft: 'bg-violet-50 text-violet-700' },
  receivable: { label: 'Thu tiền', dot: 'bg-emerald-500', chip: 'bg-emerald-50 text-emerald-800 ring-emerald-200', bar: 'bg-emerald-500', border: 'border-emerald-500', soft: 'bg-emerald-50 text-emerald-700' },
  quotation: { label: 'Báo giá', dot: 'bg-amber-500', chip: 'bg-amber-50 text-amber-800 ring-amber-200', bar: 'bg-amber-500', border: 'border-amber-500', soft: 'bg-amber-50 text-amber-700' },
  opportunity: { label: 'Cơ hội', dot: 'bg-cyan-500', chip: 'bg-cyan-50 text-cyan-800 ring-cyan-200', bar: 'bg-cyan-500', border: 'border-cyan-500', soft: 'bg-cyan-50 text-cyan-700' },
  care: { label: 'CSKH', dot: 'bg-rose-500', chip: 'bg-rose-50 text-rose-800 ring-rose-200', bar: 'bg-rose-500', border: 'border-rose-500', soft: 'bg-rose-50 text-rose-700' },
};
/** Giao diện của một sự kiện: quá hạn → đỏ, đã xong → xám gạch ngang, còn lại theo nguồn. */
export function evStyle(e: Pick<CalEvent, 'source' | 'status'>) {
  const s = SRC[e.source];
  if (e.status === 'overdue') return { chip: 'bg-red-50 text-red-800 ring-red-200', bar: 'bg-red-500', border: 'border-red-500', dot: 'bg-red-500', text: '' };
  if (e.status === 'done') return { chip: 'bg-slate-50 text-slate-500 ring-slate-200', bar: 'bg-slate-300', border: 'border-slate-300', dot: 'bg-slate-300', text: 'line-through' };
  return { chip: s.chip, bar: s.bar, border: s.border, dot: s.dot, text: '' };
}
export const LEVEL: Record<NotifLevel, { label: string; icon: string; wrap: string }> = {
  danger: { label: 'Khẩn', icon: 'AlertOctagon', wrap: 'bg-red-50 text-red-600' },
  warning: { label: 'Cảnh báo', icon: 'AlertTriangle', wrap: 'bg-amber-50 text-amber-600' },
  info: { label: 'Thông tin', icon: 'Info', wrap: 'bg-blue-50 text-blue-600' },
};
export const KIND_ICON: Record<string, string> = { task: 'ClipboardCheck', contract: 'FileText', receivable: 'Wallet', quotation: 'FileSpreadsheet', opportunity: 'Target', care: 'Headset', event: 'CalendarClock' };
