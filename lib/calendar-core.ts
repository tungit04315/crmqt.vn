// Lõi thuần (kiểm thử được) của Lịch & Thông báo: kiểu dữ liệu, kiểm tra đầu vào, phép tính ngày (giờ Việt Nam UTC+7), bố cục lưới giờ,
// và luật sinh thông báo. Không phụ thuộc Firestore/React.

export const VN_OFFSET_MS = 7 * 3600_000;
export const pad2 = (n: number) => String(n).padStart(2, '0');
/** Ngày YYYY-MM-DD theo giờ Việt Nam của một mốc thời gian. */
export const vnDate = (ms: number) => new Date(ms + VN_OFFSET_MS).toISOString().slice(0, 10);
export const vnDateOfIso = (iso: string) => (iso.length === 10 ? iso : vnDate(Date.parse(iso)));
/** Giờ:phút (HH:mm) theo giờ Việt Nam. */
export const vnTime = (iso: string) => new Date(Date.parse(iso) + VN_OFFSET_MS).toISOString().slice(11, 16);
/** Mốc UTC (ms) của `ngày + giờ` theo giờ Việt Nam. */
export const vnToMs = (ymd: string, hhmm = '00:00') => Date.parse(`${ymd}T${hhmm}:00.000Z`) - VN_OFFSET_MS;
export const isYmd = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
export const isHm = (s: unknown): s is string => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export const addDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);
export const diffDays = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400_000);
/** Thứ Hai đầu tuần chứa ngày này. */
export const startOfWeek = (ymd: string) => addDays(ymd, -((new Date(`${ymd}T00:00:00Z`).getUTCDay() + 6) % 7));
export const monthStart = (ymd: string) => `${ymd.slice(0, 7)}-01`;
/** Lưới tháng 6 hàng × 7 cột (Thứ 2 đầu tuần) — luôn đủ 42 ô để giao diện không nhảy chiều cao. */
export const monthCells = (ymd: string): string[] => { const s = startOfWeek(monthStart(ymd)); return Array.from({ length: 42 }, (_, i) => addDays(s, i)); };
export const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
export const weekdayLabel = (ymd: string) => WEEKDAYS[(new Date(`${ymd}T00:00:00Z`).getUTCDay() + 6) % 7];
export const fmtVn = (ymd: string) => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}/${ymd.slice(0, 4)}`;

// ---------------------------------------------------------------- Kiểu dữ liệu
export type CalSource = 'event' | 'task' | 'contract' | 'receivable' | 'quotation' | 'opportunity' | 'care';
export const SOURCES: { key: CalSource; label: string }[] = [
  { key: 'event', label: 'Lịch cá nhân & cuộc họp' }, { key: 'task', label: 'Hạn công việc' }, { key: 'contract', label: 'Hợp đồng hết hạn' },
  { key: 'receivable', label: 'Đến hạn thu tiền' }, { key: 'quotation', label: 'Báo giá hết hiệu lực' }, { key: 'opportunity', label: 'Dự kiến chốt cơ hội' }, { key: 'care', label: 'Hạn xử lý yêu cầu CSKH' },
];
export const EVENT_TYPES = [{ key: 'meeting', label: 'Cuộc họp' }, { key: 'visit', label: 'Gặp khách hàng' }, { key: 'call', label: 'Cuộc gọi' }, { key: 'reminder', label: 'Nhắc việc' }, { key: 'other', label: 'Khác' }] as const;
export type EventType = (typeof EVENT_TYPES)[number]['key'];
export type CalStatus = 'upcoming' | 'overdue' | 'done';
export interface CalEvent {
  id: string; source: CalSource; title: string; subtitle: string;
  start: string; end: string | null; allDay: boolean; // allDay: start/end là YYYY-MM-DD; ngược lại là ISO UTC
  status: CalStatus; ownerUid: string; ownerName: string; href: string | null; editable: boolean;
  meta?: { type: EventType; location: string; note: string; attendees: { uid: string; name: string }[]; mine: boolean };
}

// ---------------------------------------------------------------- Lịch cá nhân: kiểm tra đầu vào
export interface EventInput { title: string; type: EventType; allDay: boolean; startDate: string; endDate: string; startTime: string; endTime: string; location: string; note: string; attendeeUids: string[] }
export const MAX_ATTENDEES = 30;
export function parseEvent(raw: unknown): { ok: true; value: EventInput } | { ok: false; error: string } {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const s = (k: string, max: number) => (typeof b[k] === 'string' ? (b[k] as string).trim().slice(0, max) : '');
  const title = s('title', 200); if (!title) return { ok: false, error: 'Vui lòng nhập tiêu đề.' };
  const type = EVENT_TYPES.find(t => t.key === b.type)?.key; if (!type) return { ok: false, error: 'Loại lịch không hợp lệ.' };
  const allDay = b.allDay === true, startDate = b.startDate, endDate = b.endDate ?? b.startDate;
  if (!isYmd(startDate) || !isYmd(endDate)) return { ok: false, error: 'Ngày không hợp lệ.' };
  if (endDate < startDate) return { ok: false, error: 'Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.' };
  if (diffDays(endDate, startDate) > 60) return { ok: false, error: 'Sự kiện không được kéo dài quá 60 ngày.' };
  let startTime = '00:00', endTime = '23:59';
  if (!allDay) {
    if (!isHm(b.startTime) || !isHm(b.endTime)) return { ok: false, error: 'Giờ không hợp lệ (HH:mm).' };
    startTime = b.startTime; endTime = b.endTime;
    if (vnToMs(endDate, endTime) <= vnToMs(startDate, startTime)) return { ok: false, error: 'Giờ kết thúc phải sau giờ bắt đầu.' };
  }
  const att = Array.isArray(b.attendeeUids) ? [...new Set((b.attendeeUids as unknown[]).filter((x): x is string => typeof x === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(x)))] : [];
  if (att.length > MAX_ATTENDEES) return { ok: false, error: `Tối đa ${MAX_ATTENDEES} người tham dự.` };
  return { ok: true, value: { title, type, allDay, startDate, endDate, startTime, endTime, location: s('location', 200), note: s('note', 2000), attendeeUids: att } };
}
export const MAX_RANGE_DAYS = 100;
export function parseRange(from: string | null, to: string | null): { ok: true; from: string; to: string } | { ok: false; error: string } {
  if (!isYmd(from) || !isYmd(to)) return { ok: false, error: 'Khoảng ngày không hợp lệ.' };
  if (to < from) return { ok: false, error: 'Khoảng ngày không hợp lệ.' };
  if (diffDays(to, from) > MAX_RANGE_DAYS) return { ok: false, error: `Chỉ xem tối đa ${MAX_RANGE_DAYS} ngày một lần.` };
  return { ok: true, from, to };
}
/** Sự kiện (theo ngày VN) có giao với [from, to] không. */
export const overlapsRange = (e: Pick<CalEvent, 'start' | 'end'>, from: string, to: string) => { const s = vnDateOfIso(e.start), en = vnDateOfIso(e.end ?? e.start); return s <= to && en >= from; };
/** Các ngày (VN) mà sự kiện chiếm. Sự kiện kết thúc đúng 00:00 không chiếm thêm ngày đó. */
export function daysOf(e: Pick<CalEvent, 'start' | 'end' | 'allDay'>): string[] {
  const s = vnDateOfIso(e.start); let en = vnDateOfIso(e.end ?? e.start);
  if (!e.allDay && e.end && vnTime(e.end) === '00:00' && en > s) en = addDays(en, -1);
  const out: string[] = []; for (let d = s; d <= en && out.length <= 62; d = addDays(d, 1)) out.push(d); return out;
}
export const byStart = (a: CalEvent, b: CalEvent) => Number(b.allDay) - Number(a.allDay) || a.start.localeCompare(b.start) || a.title.localeCompare(b.title, 'vi');

// ---------------------------------------------------------------- Bố cục lưới giờ (tuần/ngày)
export interface Placed { e: CalEvent; top: number; height: number; col: number; cols: number } // top/height theo phút trong ngày
/** Xếp các sự kiện có giờ của MỘT ngày vào cột sao cho sự kiện chồng giờ nằm cạnh nhau. Sự kiện ngắn nhất vẫn cao tối thiểu `minMin` phút. */
export function layoutDay(events: CalEvent[], day: string, minMin = 30): Placed[] {
  const items = events.filter(e => !e.allDay).map(e => {
    const dayStart = vnToMs(day), s = Math.max(0, Math.round((Date.parse(e.start) - dayStart) / 60000)), rawEnd = e.end ? Math.round((Date.parse(e.end) - dayStart) / 60000) : s + minMin;
    const en = Math.min(1440, Math.max(rawEnd, s + minMin)); return { e, s, en };
  }).sort((a, b) => a.s - b.s || b.en - a.en);
  const out: Placed[] = []; let group: { e: CalEvent; s: number; en: number; col: number }[] = [], groupEnd = -1;
  const flush = () => { const cols = Math.max(1, ...group.map(g => g.col + 1)); group.forEach(g => out.push({ e: g.e, top: g.s, height: g.en - g.s, col: g.col, cols })); group = []; };
  for (const it of items) {
    if (group.length && it.s >= groupEnd) { flush(); groupEnd = -1; }
    const used = new Set(group.filter(g => g.en > it.s).map(g => g.col)); let col = 0; while (used.has(col)) col++;
    group.push({ ...it, col }); groupEnd = Math.max(groupEnd, it.en);
  }
  if (group.length) flush();
  return out;
}

// ---------------------------------------------------------------- Thông báo
export type NotifLevel = 'danger' | 'warning' | 'info';
export interface NotifCandidate { key: string; kind: string; level: NotifLevel; title: string; body: string; href: string | null; at: string }
export interface NotifSources {
  uid: string; nowMs: number; oversight?: boolean;
  tasks?: { id: string; title: string; customerName: string; deadlineAt: string | null; statusGroup: string; ownerUid: string; ownerName?: string }[];
  contracts?: { id: string; code: string; title: string; customerName: string; endDate: string | null; effectiveStatus: string; ownerUid: string; ownerName?: string }[];
  debts?: { id: string; contractCode: string; label: string; customerName: string; amount: number; paidAmount: number; dueDate: string | null; ownerUid: string; ownerName?: string }[];
  quotes?: { id: string; code: string; title: string; customerName: string; validUntil: string; effectiveStatus: string; ownerUid: string; ownerName?: string }[];
  opps?: { id: string; code: string; title: string; customerName: string; expectedCloseDate: string | null; status: string; ownerUid: string; ownerName?: string }[];
  tickets?: { id: string; code: string; title: string; customerName: string; resolveDueAt: string | null; status: string; ownerUid: string; ownerName?: string }[];
  events?: { id: string; title: string; startIso: string; allDay: boolean; startDate: string; ownerUid: string; ownerName: string; attendeeUids: string[]; createdAtMs: number }[];
}
const vnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} đ`;
export function buildNotifications(s: NotifSources): NotifCandidate[] {
  const out: NotifCandidate[] = [], today = vnDate(s.nowMs), HOUR = 3600_000;
  // Người quản lý (oversight): ngoài việc của mình, còn nhận cảnh báo KHẨN (quá hạn) của nhân viên trong phạm vi được xem, kèm tên người phụ trách.
  const mine = <T extends { ownerUid: string }>(a: T[] | undefined) => (a ?? []).filter(x => x.ownerUid === s.uid || !!s.oversight);
  const emit = (x: { ownerUid: string; ownerName?: string }, c: NotifCandidate) => { if (x.ownerUid === s.uid) out.push(c); else if (c.level === 'danger') out.push({ ...c, body: `${x.ownerName || 'Nhân viên khác'}: ${c.body}` }); };
  for (const t of mine(s.tasks)) {
    if (!t.deadlineAt || t.statusGroup === 'done' || t.statusGroup === 'cancelled') continue;
    const dl = Date.parse(t.deadlineAt), href = `/tasks/${t.id}`;
    if (dl < s.nowMs) { const days = diffDays(today, vnDate(dl)); emit(t, { key: `task-overdue:${t.id}`, kind: 'task', level: 'danger', title: 'Công việc quá hạn', body: `${t.title} — ${days > 0 ? `quá hạn ${days} ngày` : 'vừa quá hạn'}`, href, at: t.deadlineAt }); }
    else if (dl - s.nowMs <= 24 * HOUR) emit(t, { key: `task-soon:${t.id}`, kind: 'task', level: 'warning', title: 'Công việc sắp đến hạn', body: `${t.title} — hạn ${vnTime(t.deadlineAt)} ${vnDate(dl) === today ? 'hôm nay' : 'ngày mai'}`, href, at: t.deadlineAt });
  }
  for (const k of mine(s.contracts)) {
    if (!k.endDate || k.effectiveStatus === 'ended' || k.effectiveStatus === 'cancelled' || k.effectiveStatus === 'draft') continue;
    const left = diffDays(k.endDate, today); if (left < 0 || left > 30) continue;
    const band = left <= 7 ? 7 : 30;
    emit(k, { key: `contract-exp:${k.id}:${band}`, kind: 'contract', level: band === 7 ? 'danger' : 'warning', title: 'Hợp đồng sắp hết hạn', body: `${k.code} · ${k.customerName} — còn ${left} ngày (${fmtVn(k.endDate)})`, href: `/contracts/${k.id}`, at: `${k.endDate}T00:00:00.000Z` });
  }
  for (const d of mine(s.debts)) {
    const rest = d.amount - d.paidAmount; if (!d.dueDate || rest <= 0) continue;
    const left = diffDays(d.dueDate, today), href = '/finance';
    if (left < 0) emit(d, { key: `recv-overdue:${d.id}`, kind: 'receivable', level: 'danger', title: 'Khoản thu quá hạn', body: `${d.customerName} · ${d.contractCode} — còn ${vnd(rest)}, quá hạn ${-left} ngày`, href, at: `${d.dueDate}T00:00:00.000Z` });
    else if (left <= 7) emit(d, { key: `recv-soon:${d.id}`, kind: 'receivable', level: 'warning', title: 'Khoản thu sắp đến hạn', body: `${d.customerName} · ${d.contractCode} — ${vnd(rest)}, hạn ${fmtVn(d.dueDate)}`, href, at: `${d.dueDate}T00:00:00.000Z` });
  }
  for (const q of mine(s.quotes)) {
    if (q.effectiveStatus !== 'sent') continue; const left = diffDays(q.validUntil, today);
    if (left >= 0 && left <= 3) emit(q, { key: `quote-exp:${q.id}`, kind: 'quotation', level: 'warning', title: 'Báo giá sắp hết hiệu lực', body: `${q.code} · ${q.customerName} — hiệu lực đến ${fmtVn(q.validUntil)}`, href: `/quotations/${q.id}`, at: `${q.validUntil}T00:00:00.000Z` });
  }
  for (const o of mine(s.opps)) {
    if (o.status !== 'open' || !o.expectedCloseDate) continue; const left = diffDays(o.expectedCloseDate, today);
    if (left < 0) emit(o, { key: `opp-late:${o.id}`, kind: 'opportunity', level: 'warning', title: 'Cơ hội đã quá ngày dự kiến chốt', body: `${o.code} · ${o.title} — dự kiến ${fmtVn(o.expectedCloseDate)}, hãy cập nhật`, href: `/opportunities/${o.id}`, at: `${o.expectedCloseDate}T00:00:00.000Z` });
    else if (left <= 7) emit(o, { key: `opp-soon:${o.id}`, kind: 'opportunity', level: 'info', title: 'Cơ hội sắp đến ngày chốt', body: `${o.code} · ${o.title} — dự kiến ${fmtVn(o.expectedCloseDate)}`, href: `/opportunities/${o.id}`, at: `${o.expectedCloseDate}T00:00:00.000Z` });
  }
  for (const t of mine(s.tickets)) {
    if (!t.resolveDueAt || !['new', 'in_progress', 'waiting_customer'].includes(t.status)) continue;
    const dl = Date.parse(t.resolveDueAt), href = `/care/tickets/${t.id}`;
    if (dl < s.nowMs) emit(t, { key: `care-overdue:${t.id}`, kind: 'care', level: 'danger', title: 'Yêu cầu CSKH quá hạn xử lý', body: `${t.code} · ${t.customerName} — ${t.title}`, href, at: t.resolveDueAt });
    else if (dl - s.nowMs <= 4 * HOUR) emit(t, { key: `care-soon:${t.id}`, kind: 'care', level: 'warning', title: 'Yêu cầu CSKH sắp đến hạn', body: `${t.code} · ${t.customerName} — hạn ${vnTime(t.resolveDueAt)}`, href, at: t.resolveDueAt });
  }
  for (const e of s.events ?? []) {
    const involved = e.ownerUid === s.uid || e.attendeeUids.includes(s.uid); if (!involved) continue;
    const st = e.allDay ? vnToMs(e.startDate) : Date.parse(e.startIso), href = '/notifications';
    if (e.ownerUid !== s.uid && s.nowMs - e.createdAtMs <= 7 * 86400_000 && st >= s.nowMs - 86400_000) out.push({ key: `event-invite:${e.id}`, kind: 'event', level: 'info', title: 'Bạn được mời tham dự', body: `${e.title} — ${e.ownerName} · ${e.allDay ? fmtVn(e.startDate) : `${vnTime(e.startIso)} ${fmtVn(vnDateOfIso(e.startIso))}`}`, href, at: new Date(e.createdAtMs).toISOString() });
    if (!e.allDay && st >= s.nowMs && st - s.nowMs <= 60 * 60_000) out.push({ key: `event-soon:${e.id}:${e.startIso}`, kind: 'event', level: 'info', title: 'Sắp đến giờ', body: `${e.title} — bắt đầu lúc ${vnTime(e.startIso)}`, href, at: e.startIso });
    if (e.allDay && e.startDate === today) out.push({ key: `event-today:${e.id}:${e.startDate}`, kind: 'event', level: 'info', title: 'Lịch cả ngày hôm nay', body: e.title, href, at: `${e.startDate}T00:00:00.000Z` });
  }
  return out;
}
export const NOTIF_THROTTLE_MS = 5 * 60_000;
