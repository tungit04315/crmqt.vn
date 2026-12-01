// Phép tính lịch cho bộ chọn khoảng ngày — hàm thuần (kiểm thử được). Ngày dạng YYYY-MM-DD, tuần bắt đầu Thứ 2.
import { resolveRange, type PeriodKey, type Range } from './period';

export interface PeriodValue { period: PeriodKey; from?: string; to?: string }
export const WEEK = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const pad = (n: number) => String(n).padStart(2, '0');
export const fmtDay = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
export const monthOf = (d: string) => d.slice(0, 7);
export const shiftMonth = (m: string, n: number) => { const t = Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1 + n; return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`; };
export const daysIn = (m: string) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();
/** Các ô của lưới tháng: số ô trống đầu tháng (Thứ 2 là đầu tuần) + danh sách ngày. */
export function monthGrid(m: string): (string | null)[] {
  const lead = (new Date(`${m}-01T00:00:00Z`).getUTCDay() + 6) % 7;
  return [...Array<null>(lead).fill(null), ...Array.from({ length: daysIn(m) }, (_, i) => `${m}-${pad(i + 1)}`)];
}
export const rangeOf = (v: PeriodValue, nowMs: number): Range => {
  const r = resolveRange(v.period, nowMs, { from: v.from, to: v.to });
  return 'error' in r ? resolveRange('thisMonth', nowMs) as Range : r;
};

