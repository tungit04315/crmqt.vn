// Cấu hình lương & hoa hồng — HÀM THUẦN. Không có con số cố định: mọi tham số do quản trị nhập ở Cài đặt.
export const KINDS = ['web', 'seo', 'tick'] as const;
export type SvcKind = (typeof KINDS)[number];
export const KIND_NAMES: Record<SvcKind, string> = { web: 'Thiết kế Web', seo: 'SEO', tick: 'Tích xanh' };
/** Khóa loại dịch vụ dùng cho bảng hoa hồng riêng: web/seo/tick hoặc `custom:<mã loại của mẫu hợp đồng tùy chỉnh>`. */
export const CUSTOM_PREFIX = 'custom:';
export const kindKeyOf = (docKind: string | null | undefined, templateCode?: string | null): string | null => (docKind === 'custom' ? (templateCode ? `${CUSTOM_PREFIX}${templateCode}` : null) : docKind ?? null);
export const kindName = (key: string, names: Record<string, string> = {}): string => names[key] ?? (KIND_NAMES as Record<string, string>)[key] ?? (key.startsWith(CUSTOM_PREFIX) ? key.slice(CUSTOM_PREFIX.length) : key);
const MAX_CUSTOM_KINDS = 50;
export interface Tier { from: number; rate: number }
export interface PayrollSettings {
  standardDays: { mode: 'fixed' | 'auto'; fixed: number };
  /** 0 = Chủ nhật … 6 = Thứ bảy; ngày làm việc trong tuần (dùng khi mode auto) */
  workWeekdays: number[];
  workStart: string; workEnd: string; graceMinutes: number; halfDayHours: number; fullDayHours: number;
  office: { lat: number; lng: number; radiusM: number } | null;
  payday: number;
  commission: { method: 'progressive' | 'whole'; tiers: Tier[]; byKind: Record<string, Tier[] | null>; onSignPercent: number };
}
export const DEFAULT_SETTINGS: PayrollSettings = {
  standardDays: { mode: 'auto', fixed: 26 }, workWeekdays: [1, 2, 3, 4, 5, 6], workStart: '08:00', workEnd: '17:30', graceMinutes: 0, halfDayHours: 4, fullDayHours: 8, office: null, payday: 5,
  commission: { method: 'progressive', tiers: [], byKind: { web: null, seo: null, tick: null }, onSignPercent: 50 },
};
type R<T> = { ok: true; value: T } | { ok: false; error: string };
const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Bậc thang: `from` tăng dần ngặt, bậc đầu bắt đầu từ 0, tỷ lệ 0–100. */
export function parseTiers(raw: unknown, label: string): R<Tier[]> {
  if (!Array.isArray(raw)) return { ok: false, error: `${label}: dữ liệu không hợp lệ.` };
  if (raw.length > 30) return { ok: false, error: `${label}: tối đa 30 bậc.` };
  const out: Tier[] = [];
  for (const t of raw) {
    const from = num((t as Tier)?.from), rate = num((t as Tier)?.rate);
    if (!Number.isFinite(from) || from < 0 || !Number.isFinite(rate) || rate < 0 || rate > 100) return { ok: false, error: `${label}: mỗi bậc cần doanh thu từ ≥ 0 và tỷ lệ 0–100%.` };
    out.push({ from: Math.round(from), rate: Math.round(rate * 100) / 100 });
  }
  out.sort((a, b) => a.from - b.from);
  if (out.length && out[0].from !== 0) return { ok: false, error: `${label}: bậc đầu tiên phải bắt đầu từ 0.` };
  if (out.some((t, i) => i && t.from === out[i - 1].from)) return { ok: false, error: `${label}: các bậc không được trùng mức bắt đầu.` };
  return { ok: true, value: out };
}
export function parseSettings(raw: unknown): R<PayrollSettings> {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const sd = b.standardDays ?? {}, mode = sd.mode === 'fixed' ? 'fixed' : 'auto', fixed = num(sd.fixed);
  if (mode === 'fixed' && !(fixed >= 1 && fixed <= 31)) return { ok: false, error: 'Ngày công chuẩn phải từ 1 đến 31.' };
  const wd = Array.isArray(b.workWeekdays) ? [...new Set(b.workWeekdays.map(Number))].filter(d => Number.isInteger(d) && d >= 0 && d <= 6).sort() : [];
  if (!wd.length) return { ok: false, error: 'Chọn ít nhất một ngày làm việc trong tuần.' };
  if (!TIME.test(b.workStart) || !TIME.test(b.workEnd) || b.workStart >= b.workEnd) return { ok: false, error: 'Giờ vào / giờ tan không hợp lệ (giờ vào phải trước giờ tan).' };
  const grace = num(b.graceMinutes), half = num(b.halfDayHours), full = num(b.fullDayHours), pay = num(b.payday);
  if (!(grace >= 0 && grace <= 240)) return { ok: false, error: 'Số phút bỏ qua đi trễ phải từ 0 đến 240.' };
  if (!(half > 0 && full >= half && full <= 24)) return { ok: false, error: 'Số giờ tính nửa ngày phải > 0 và không lớn hơn số giờ tính đủ ngày.' };
  if (!Number.isInteger(pay) || pay < 1 || pay > 31) return { ok: false, error: 'Ngày trả lương phải từ 1 đến 31.' };
  let office: PayrollSettings['office'] = null;
  if (b.office && (b.office.lat !== '' || b.office.lng !== '')) {
    const lat = num(b.office.lat), lng = num(b.office.lng), r = num(b.office.radiusM);
    if (!(lat >= -90 && lat <= 90) || !(lng >= -180 && lng <= 180) || !(r >= 20 && r <= 5000)) return { ok: false, error: 'Vị trí công ty không hợp lệ (bán kính 20–5000 m).' };
    office = { lat, lng, radiusM: Math.round(r) };
  }
  const cm = b.commission ?? {}, t = parseTiers(cm.tiers ?? [], 'Bậc hoa hồng chung'); if (!t.ok) return t;
  const byKind: Record<string, Tier[] | null> = { web: null, seo: null, tick: null }, rawKinds = (cm.byKind && typeof cm.byKind === 'object' ? cm.byKind : {}) as Record<string, unknown>;
  const keys = [...KINDS as readonly string[], ...Object.keys(rawKinds).filter(k => k.startsWith(CUSTOM_PREFIX) && k.length > CUSTOM_PREFIX.length && k.length <= 60 && !/[./\[\]*`]/.test(k)).slice(0, MAX_CUSTOM_KINDS)];
  for (const k of keys) { const v = rawKinds[k]; if (Array.isArray(v) && v.length) { const p = parseTiers(v, `Bậc hoa hồng ${kindName(k)}`); if (!p.ok) return p; byKind[k] = p.value; } else if (k.startsWith(CUSTOM_PREFIX)) byKind[k] = null; }
  const sign = num(cm.onSignPercent);
  if (!(sign >= 0 && sign <= 100)) return { ok: false, error: 'Tỷ lệ chi khi ký hợp đồng phải từ 0 đến 100%.' };
  return { ok: true, value: { standardDays: { mode, fixed: mode === 'fixed' ? fixed : (Number.isFinite(fixed) && fixed >= 1 && fixed <= 31 ? fixed : 26) }, workWeekdays: wd, workStart: b.workStart, workEnd: b.workEnd, graceMinutes: grace, halfDayHours: half, fullDayHours: full, office, payday: pay,
    commission: { method: cm.method === 'whole' ? 'whole' : 'progressive', tiers: t.value, byKind, onSignPercent: sign } } };
}
/** Bảng bậc thang áp cho một loại dịch vụ: bảng riêng nếu có, không thì bảng chung. */
export const tiersFor = (s: PayrollSettings, kind: string | null | undefined): Tier[] => ((kind && s.commission.byKind[kind]) || s.commission.tiers);

/** Hoa hồng cho `revenue` (tổng doanh thu tháng của một người). progressive: từng phần; whole: bậc đạt được áp cho toàn bộ. */
export function commissionFor(revenue: number, tiers: Tier[], method: 'progressive' | 'whole'): number {
  if (revenue <= 0 || !tiers.length) return 0;
  if (method === 'whole') { let r = 0; for (const t of tiers) if (revenue >= t.from) r = t.rate; return Math.round(revenue * r / 100); }
  let sum = 0;
  tiers.forEach((t, i) => { const to = i + 1 < tiers.length ? tiers[i + 1].from : Infinity; if (revenue > t.from) sum += (Math.min(revenue, to) - t.from) * t.rate / 100; });
  return Math.round(sum);
}
/** Số ngày làm việc chuẩn của tháng (YYYY-MM). */
export function standardDaysOf(s: PayrollSettings, month: string): number {
  if (s.standardDays.mode === 'fixed') return s.standardDays.fixed;
  const [y, m] = month.split('-').map(Number); let n = 0;
  for (let d = 1, last = new Date(Date.UTC(y, m, 0)).getUTCDate(); d <= last; d++) if (s.workWeekdays.includes(new Date(Date.UTC(y, m - 1, d)).getUTCDay())) n++;
  return n;
}
/** Lương theo ngày công = lương cơ bản ÷ ngày công chuẩn × ngày công thực tế (làm tròn đồng). */
export const proratedSalary = (base: number, standardDays: number, worked: number) => (standardDays > 0 ? Math.round(base / standardDays * worked) : 0);
