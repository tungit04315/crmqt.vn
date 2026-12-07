// Lịch tổng hợp: (1) lịch cá nhân/cuộc họp do người dùng tạo (collection `calendarEvents`, chỉ máy chủ đọc/ghi) và
// (2) các mốc thời hạn lấy từ phân hệ khác — dùng lại ĐÚNG các bộ tải đã có phân quyền/phạm vi dữ liệu (công ty / phòng ban / của mình),
// nên người dùng không thấy mốc của dữ liệu ngoài phạm vi của họ. Chỉ đọc đối với các mốc phái sinh.
import { Timestamp } from 'firebase-admin/firestore';
import { adminDb } from './firebase-admin';
import { HttpError } from './errors';
import type { Ctx } from './auth';
import { loadCare, loadContracts, loadReceivables, loadTasks } from './reports';
import { listQuotations } from './quotations';
import { listOpportunities } from './opportunities';
import {
  byStart, overlapsRange, parseEvent, parseRange, vnDate, vnDateOfIso, vnToMs, type CalEvent, type CalStatus, type EventInput, type NotifSources,
} from '../calendar-core';

const col = () => adminDb().collection('calendarEvents');
const LIMIT = 1500;
const ts = (v: unknown) => ((v as { toMillis?: () => number } | null | undefined)?.toMillis?.() ?? null);

export interface EventDoc extends EventInput {
  organizationId: string; ownerUid: string; ownerName: string; attendees: { uid: string; name: string }[]; startAt: Timestamp; endAt: Timestamp;
  createdAt: Timestamp | null; updatedAt: Timestamp | null; deletedAt: Timestamp | null;
}
const startEndOf = (v: EventInput) => ({ startAt: Timestamp.fromMillis(vnToMs(v.startDate, v.allDay ? '00:00' : v.startTime)), endAt: Timestamp.fromMillis(vnToMs(v.endDate, v.allDay ? '23:59' : v.endTime)) });

function toEvent(id: string, d: EventDoc, uid: string): CalEvent {
  const allDay = !!d.allDay, mine = d.ownerUid === uid;
  return {
    id, source: 'event', title: d.title, subtitle: mine ? (d.location || '') : `Do ${d.ownerName} mời${d.location ? ` · ${d.location}` : ''}`,
    start: allDay ? d.startDate : new Date(ts(d.startAt) ?? 0).toISOString(), end: allDay ? d.endDate : new Date(ts(d.endAt) ?? 0).toISOString(), allDay,
    status: 'upcoming', ownerUid: d.ownerUid, ownerName: d.ownerName, href: null, editable: mine,
    meta: { type: d.type, location: d.location ?? '', note: d.note ?? '', attendees: d.attendees ?? [], mine },
  };
}
/** Lịch cá nhân mà người dùng là chủ hoặc người được mời (chưa xóa). */
export async function myEventDocs(c: Ctx): Promise<{ id: string; d: EventDoc }[]> {
  const [own, inv] = await Promise.all([
    col().where('organizationId', '==', c.orgId).where('ownerUid', '==', c.uid).limit(LIMIT).get(),
    col().where('organizationId', '==', c.orgId).where('attendeeUids', 'array-contains', c.uid).limit(LIMIT).get(),
  ]);
  const m = new Map<string, EventDoc>(); [...own.docs, ...inv.docs].forEach(s => m.set(s.id, s.data() as EventDoc));
  return [...m].filter(([, d]) => !d.deletedAt).map(([id, d]) => ({ id, d }));
}

export const deps = {
  loaders: { tasks: loadTasks, contracts: loadContracts, receivables: loadReceivables, care: loadCare, quotes: listQuotations, opps: listOpportunities },
};
const safe = async <T,>(p: () => Promise<T>): Promise<T | null> => { try { return await p(); } catch { return null; } };

/** Tải thô các nguồn theo phạm vi của người dùng (một nguồn lỗi/không đủ quyền thì bỏ qua, không làm hỏng cả lịch). */
export async function loadSources(c: Ctx) {
  const L = deps.loaders;
  const [tasks, contracts, recv, care, quotes, opps] = await Promise.all([safe(() => L.tasks(c)), safe(() => L.contracts(c)), safe(() => L.receivables(c)), safe(() => L.care(c)), safe(() => L.quotes(c)), safe(() => L.opps(c))]);
  return { tasks, contracts, recv, care, quotes, opps };
}
export type RawSources = Awaited<ReturnType<typeof loadSources>>;

/** Dựng các mốc phái sinh trong [from, to] (YYYY-MM-DD, giờ VN). Thuần: nhận dữ liệu đã tải. */
export function deriveEvents(src: RawSources, from: string, to: string, nowMs: number): CalEvent[] {
  const today = vnDate(nowMs), out: CalEvent[] = [];
  const inR = (d: string | null | undefined): d is string => !!d && d >= from && d <= to;
  for (const t of src.tasks?.items ?? []) {
    const r = t.row; if (!r.deadlineAt || r.statusGroup === 'cancelled' || !inR(vnDateOfIso(r.deadlineAt))) continue;
    const done = r.statusGroup === 'done', st: CalStatus = done ? 'done' : r.overdue ? 'overdue' : 'upcoming';
    out.push({ id: `task:${r.id}`, source: 'task', title: r.title, subtitle: [r.code, r.customerName].filter(Boolean).join(' · '), start: r.deadlineAt, end: null, allDay: false, status: st, ownerUid: t.ownerUid, ownerName: r.ownerName, href: `/tasks/${r.id}`, editable: false });
  }
  for (const k of src.contracts?.items ?? []) {
    const r = k.row; if (!inR(r.endDate) || ['draft', 'cancelled', 'ended'].includes(r.effectiveStatus)) continue;
    out.push({ id: `contract:${r.id}`, source: 'contract', title: `Hợp đồng hết hạn: ${r.code}`, subtitle: [r.title, r.customerName].filter(Boolean).join(' · '), start: r.endDate, end: null, allDay: true, status: r.endDate < today ? 'overdue' : 'upcoming', ownerUid: k.ownerUid, ownerName: r.ownerName, href: `/contracts/${r.id}`, editable: false });
  }
  for (const w of src.recv?.items ?? []) {
    const r = w.row; if (r.kind !== 'debt' || !inR(r.dueDate) || r.amount - r.paidAmount <= 0) continue;
    out.push({ id: `receivable:${r.id}`, source: 'receivable', title: `Đến hạn thu: ${Math.round(r.amount - r.paidAmount).toLocaleString('vi-VN')} đ`, subtitle: [r.contractCode, r.customerName, r.label].filter(Boolean).join(' · '), start: r.dueDate, end: null, allDay: true, status: r.dueDate < today ? 'overdue' : 'upcoming', ownerUid: w.ownerUid, ownerName: r.ownerName, href: '/finance', editable: false });
  }
  for (const q of src.quotes?.items ?? []) {
    if (q.effectiveStatus !== 'sent' || !inR(q.validUntil)) continue;
    out.push({ id: `quotation:${q.id}`, source: 'quotation', title: `Báo giá hết hiệu lực: ${q.code}`, subtitle: [q.title, q.customerName].filter(Boolean).join(' · '), start: q.validUntil, end: null, allDay: true, status: 'upcoming', ownerUid: q.ownerUid, ownerName: q.ownerName, href: `/quotations/${q.id}`, editable: false });
  }
  for (const o of src.opps?.items ?? []) {
    if (o.status !== 'open' || !inR(o.expectedCloseDate)) continue;
    out.push({ id: `opportunity:${o.id}`, source: 'opportunity', title: `Dự kiến chốt: ${o.title}`, subtitle: [o.code, o.customerName].filter(Boolean).join(' · '), start: o.expectedCloseDate!, end: null, allDay: true, status: o.expectedCloseDate! < today ? 'overdue' : 'upcoming', ownerUid: o.ownerUid, ownerName: o.ownerName, href: `/opportunities/${o.id}`, editable: false });
  }
  for (const w of src.care?.items ?? []) {
    const r = w.row; if (!r.resolveDueAt || !['new', 'in_progress', 'waiting_customer'].includes(r.status) || !inR(vnDateOfIso(r.resolveDueAt))) continue;
    out.push({ id: `care:${r.id}`, source: 'care', title: `Hạn xử lý: ${r.title}`, subtitle: [r.code, r.customerName].filter(Boolean).join(' · '), start: r.resolveDueAt, end: null, allDay: false, status: Date.parse(r.resolveDueAt) < nowMs ? 'overdue' : 'upcoming', ownerUid: w.ownerUid, ownerName: r.assigneeName, href: `/care/tickets/${r.id}`, editable: false });
  }
  return out;
}

export async function listCalendar(c: Ctx, sp: URLSearchParams, nowMs = Date.now()) {
  const p = parseRange(sp.get('from'), sp.get('to')); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  const [docs, src] = await Promise.all([myEventDocs(c), loadSources(c)]);
  const mine = docs.map(({ id, d }) => toEvent(id, d, c.uid)).filter(e => overlapsRange(e, p.from, p.to));
  const events = [...mine, ...deriveEvents(src, p.from, p.to, nowMs)].sort(byStart);
  return { from: p.from, to: p.to, events, today: vnDate(nowMs), me: { uid: c.uid }, partial: [src.tasks, src.contracts, src.recv, src.care, src.quotes, src.opps].some(x => !!x && ('partial' in x ? x.partial : x.truncated)) };
}

// ---------------------------------------------------------------- Lịch cá nhân: ghi
async function resolveAttendees(c: Ctx, uids: string[]) {
  const ids = uids.filter(u => u !== c.uid); if (!ids.length) return [];
  const db = adminDb(), snaps = await db.getAll(...ids.map(u => db.doc(`users/${u}`)));
  const ok = snaps.filter(s => { const u = s.data(); return u && u.organizationId === c.orgId && u.status === 'active'; });
  if (ok.length !== ids.length) throw new HttpError(400, 'invalid', 'Có người tham dự không hợp lệ hoặc không thuộc công ty.');
  return ok.map(s => ({ uid: s.id, name: (s.data()!.displayName || s.data()!.email || s.id) as string }));
}
export async function createEvent(c: Ctx, raw: unknown) {
  const p = parseEvent(raw); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  const attendees = await resolveAttendees(c, p.value.attendeeUids), ref = col().doc();
  const doc: EventDoc = { ...p.value, attendeeUids: attendees.map(a => a.uid), attendees, organizationId: c.orgId, ownerUid: c.uid, ownerName: c.name, ...startEndOf(p.value), createdAt: Timestamp.now(), updatedAt: Timestamp.now(), deletedAt: null };
  await ref.set(doc); return { event: toEvent(ref.id, doc, c.uid) };
}
async function ownEvent(c: Ctx, id: string) {
  const d = (await col().doc(id).get()).data() as EventDoc | undefined;
  if (!d || d.organizationId !== c.orgId || d.deletedAt || (d.ownerUid !== c.uid && !(d.attendeeUids ?? []).includes(c.uid))) throw new HttpError(404, 'not-found', 'Không tìm thấy lịch.');
  if (d.ownerUid !== c.uid) throw new HttpError(403, 'forbidden', 'Chỉ người tạo mới được sửa hoặc xóa lịch này.');
  return d;
}
export async function updateEvent(c: Ctx, id: string, raw: unknown) {
  const pre = await ownEvent(c, id), p = parseEvent(raw); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  const attendees = await resolveAttendees(c, p.value.attendeeUids);
  const patch = { ...p.value, attendeeUids: attendees.map(a => a.uid), attendees, ...startEndOf(p.value), updatedAt: Timestamp.now() };
  await col().doc(id).update(patch); return { event: toEvent(id, { ...pre, ...patch }, c.uid) };
}
export async function deleteEvent(c: Ctx, id: string) { await ownEvent(c, id); await col().doc(id).update({ deletedAt: Timestamp.now(), updatedAt: Timestamp.now() }); return { ok: true }; }

/** Người có thể mời: nhân sự đang hoạt động cùng công ty (chỉ tên + phòng ban). */
export async function colleagues(c: Ctx) {
  const snap = await adminDb().collection('users').where('organizationId', '==', c.orgId).where('status', '==', 'active').get();
  return { users: snap.docs.filter(d => d.id !== c.uid).map(d => ({ uid: d.id, displayName: (d.data().displayName || d.data().email || d.id) as string, departmentId: (d.data().departmentId ?? null) as string | null })).sort((a, b) => a.displayName.localeCompare(b.displayName, 'vi')) };
}

/** Dữ liệu gọn cho bộ sinh thông báo (cùng nguồn với lịch). */
export async function notificationSources(c: Ctx, nowMs: number): Promise<NotifSources> {
  const [docs, src] = await Promise.all([myEventDocs(c), loadSources(c)]);
  return {
    uid: c.uid, nowMs, oversight: ['super_admin', 'director', 'manager'].includes(c.role),
    tasks: src.tasks?.items.map(w => ({ id: w.row.id, title: w.row.title, customerName: w.row.customerName, deadlineAt: w.row.deadlineAt, statusGroup: w.row.statusGroup, ownerUid: w.ownerUid, ownerName: w.row.ownerName })),
    contracts: src.contracts?.items.map(w => ({ id: w.row.id, code: w.row.code, title: w.row.title, customerName: w.row.customerName, endDate: w.row.endDate, effectiveStatus: w.row.effectiveStatus, ownerUid: w.ownerUid, ownerName: w.row.ownerName })),
    debts: src.recv?.items.flatMap(w => (w.row.kind === 'debt' ? [{ id: w.row.id, contractCode: w.row.contractCode, label: w.row.label, customerName: w.row.customerName, amount: w.row.amount, paidAmount: w.row.paidAmount, dueDate: w.row.dueDate, ownerUid: w.ownerUid, ownerName: w.row.ownerName }] : [])),
    quotes: src.quotes?.items.map(q => ({ id: q.id, code: q.code, title: q.title, customerName: q.customerName, validUntil: q.validUntil, effectiveStatus: q.effectiveStatus, ownerUid: q.ownerUid, ownerName: q.ownerName })),
    opps: src.opps?.items.map(o => ({ id: o.id, code: o.code, title: o.title, customerName: o.customerName, expectedCloseDate: o.expectedCloseDate, status: o.status, ownerUid: o.ownerUid, ownerName: o.ownerName })),
    tickets: src.care?.items.map(w => ({ id: w.row.id, code: w.row.code, title: w.row.title, customerName: w.row.customerName, resolveDueAt: w.row.resolveDueAt, status: w.row.status, ownerUid: w.ownerUid, ownerName: w.row.assigneeName })),
    events: docs.map(({ id, d }) => ({ id, title: d.title, startIso: new Date(ts(d.startAt) ?? 0).toISOString(), allDay: !!d.allDay, startDate: d.startDate, ownerUid: d.ownerUid, ownerName: d.ownerName, attendeeUids: d.attendeeUids ?? [], createdAtMs: ts(d.createdAt) ?? 0 })),
  };
}
