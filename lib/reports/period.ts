// Kỳ báo cáo. Hàm thuần; mọi ngày tính theo giờ Việt Nam (UTC+7), dạng YYYY-MM-DD, khoảng đóng hai đầu.
export type PeriodKey = 'today' | 'yesterday' | 'last7' | 'last30' | 'thisMonth' | 'lastMonth' | 'thisQuarter' | 'lastQuarter' | 'thisYear' | 'lastYear' | 'custom';
export interface Range { from: string; to: string }
export const PERIOD_LABEL: Record<PeriodKey, string> = {
  today: 'Hôm nay', yesterday: 'Hôm qua', last7: '7 ngày gần nhất', last30: '30 ngày gần nhất', thisMonth: 'Tháng hiện tại', lastMonth: 'Tháng trước',
  thisQuarter: 'Quý hiện tại', lastQuarter: 'Quý trước', thisYear: 'Năm hiện tại', lastYear: 'Năm trước', custom: 'Khoảng thời gian tùy chọn',
};
export const PERIOD_KEYS = Object.keys(PERIOD_LABEL) as PeriodKey[];
export const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;

const MS = 86_400_000, VN = 7 * 3_600_000;
const toMs = (d: string) => Date.parse(d + 'T00:00:00Z');
const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDaysStr = (d: string, n: number) => fromMs(toMs(d) + n * MS);
export const daysBetween = (a: string, b: string) => Math.round((toMs(b) - toMs(a)) / MS);
/** Ngày (giờ VN) của một thời điểm epoch-ms. */
export const todayVN = (nowMs: number) => fromMs(nowMs + VN);
/** Ngày VN của chuỗi ISO: chuỗi có giờ (…T…) đổi sang giờ VN; chuỗi chỉ có ngày giữ nguyên. Không hợp lệ → null. */
export function dateOf(iso: string | null | undefined): string | null {
  if (!iso) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const t = Date.parse(iso); return Number.isNaN(t) ? null : fromMs(t + VN);
}
export const inRange = (d: string | null, r: Range) => !!d && d >= r.from && d <= r.to;

const monthStart = (d: string) => d.slice(0, 7) + '-01';
const monthEnd = (d: string) => { const [y, m] = d.split('-').map(Number); return fromMs(Date.UTC(y, m, 0)); };
const addMonthsStr = (d: string, n: number) => { const [y, m] = d.split('-').map(Number), t = new Date(Date.UTC(y, m - 1 + n, 1)); return fromMs(t.getTime()); };
const quarterStart = (d: string) => { const [y, m] = d.split('-').map(Number); return `${y}-${String(Math.floor((m - 1) / 3) * 3 + 1).padStart(2, '0')}-01`; };

/** Quy đổi kỳ → khoảng ngày. `custom` bắt buộc có from/to hợp lệ, from ≤ to, tối đa 3 năm. */
export function resolveRange(key: PeriodKey, nowMs: number, custom?: { from?: string; to?: string }): Range | { error: string } {
  const t = todayVN(nowMs);
  switch (key) {
    case 'today': return { from: t, to: t };
    case 'yesterday': { const y = addDaysStr(t, -1); return { from: y, to: y }; }
    case 'last7': return { from: addDaysStr(t, -6), to: t };
    case 'last30': return { from: addDaysStr(t, -29), to: t };
    case 'thisMonth': return { from: monthStart(t), to: t };
    case 'lastMonth': { const s = addMonthsStr(monthStart(t), -1); return { from: s, to: monthEnd(s) }; }
    case 'thisQuarter': return { from: quarterStart(t), to: t };
    case 'lastQuarter': { const s = addMonthsStr(quarterStart(t), -3); return { from: s, to: addDaysStr(addMonthsStr(s, 3), -1) }; }
    case 'thisYear': return { from: t.slice(0, 4) + '-01-01', to: t };
    case 'lastYear': { const y = Number(t.slice(0, 4)) - 1; return { from: `${y}-01-01`, to: `${y}-12-31` }; }
    case 'custom': {
      if (!isDate(custom?.from) || !isDate(custom?.to)) return { error: 'Khoảng thời gian tùy chọn không hợp lệ.' };
      if (custom!.from! > custom!.to!) return { error: 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.' };
      if (daysBetween(custom!.from!, custom!.to!) > 1100) return { error: 'Khoảng thời gian tối đa 3 năm.' };
      return { from: custom!.from!, to: custom!.to! };
    }
  }
}
/** Kỳ liền trước để so sánh: tháng/quý/năm lịch → kỳ lịch trước; còn lại → cùng độ dài ngay trước. */
export function previousRange(key: PeriodKey, r: Range): Range {
  if (key === 'thisMonth' || key === 'lastMonth') { const s = addMonthsStr(monthStart(r.from), -1), len = daysBetween(r.from, r.to); return { from: s, to: minDate(addDaysStr(s, len), monthEnd(s)) }; }
  if (key === 'thisQuarter' || key === 'lastQuarter') { const s = addMonthsStr(r.from, -3), len = daysBetween(r.from, r.to); return { from: s, to: minDate(addDaysStr(s, len), addDaysStr(addMonthsStr(s, 3), -1)) }; }
  if (key === 'thisYear' || key === 'lastYear') { const y = Number(r.from.slice(0, 4)) - 1, len = daysBetween(r.from, r.to); return { from: `${y}-01-01`, to: minDate(addDaysStr(`${y}-01-01`, len), `${y}-12-31`) }; }
  const len = daysBetween(r.from, r.to) + 1; return { from: addDaysStr(r.from, -len), to: addDaysStr(r.from, -1) };
}
const minDate = (a: string, b: string) => (a < b ? a : b);

/** Nhóm theo ngày nếu kỳ ≤ 62 ngày, ngược lại theo tháng. Trả về danh sách nhãn theo thứ tự và hàm xếp một ngày vào nhóm. */
export function buckets(r: Range): { unit: 'day' | 'month'; labels: string[]; of: (d: string) => string } {
  if (daysBetween(r.from, r.to) <= 62) {
    const labels: string[] = []; for (let d = r.from; d <= r.to; d = addDaysStr(d, 1)) labels.push(d);
    return { unit: 'day', labels, of: d => d };
  }
  const labels: string[] = []; for (let d = monthStart(r.from); d <= r.to; d = addMonthsStr(d, 1)) labels.push(d.slice(0, 7));
  return { unit: 'month', labels, of: d => d.slice(0, 7) };
}
export const growthPct = (cur: number, prev: number): number | null => (prev === 0 ? null : Math.round(((cur - prev) / prev) * 1000) / 10);
