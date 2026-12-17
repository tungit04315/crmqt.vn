// Thu tiền & Công nợ phía máy chủ. Mọi thao tác ghi đều qua transaction; quyền ghi (RECV_WRITE_ROLES) và phạm vi xem kiểm tra tại đây.
// Khoản đã thu KHÔNG xóa được — chỉ hủy kèm lý do (giữ vết kiểm toán). Mỗi hợp đồng có đúng một kế hoạch thu (khóa bằng receivablePlans/{org}_{contractId}).
import { FieldValue, Timestamp, type Query } from 'firebase-admin/firestore';
import { adminDb } from './firebase-admin';
import { HttpError } from './errors';
import type { Ctx } from './auth';
import { iso } from './opportunities';
import { listContracts } from './contracts';
import { AGING, RECV_WRITE_ROLES, agingKey, inRecvScope, overdueDays, parseDueDate, parsePayment, parsePlan, parseVoid, receivableStatus, recvScope, remainingOf, suggestPlan, type RScope } from '../receivable-core';
import { seoSchedule, seoInstallments, tickInstallments, webInstallments } from '../contract-doc/payment';
import { todayVN } from '../quotation-core';
import { getCompany } from './company';
import { qrImageUrl } from './vietqr';
import { EmailJsMailer, type Mailer } from './mailer';
import { reminderEmail } from './receivable-mail';
import type { PaymentDto, PendingPlanDto, PlanItem, ReceivableDto, ReceivableHistoryDto, ReceivableSummary } from '@/types/receivable';

/** Điểm thay thế phụ thuộc ngoài (kiểm thử / đổi nhà cung cấp email). */
export const deps = { mailer: (): Mailer => EmailJsMailer.fromEnv(), now: () => Date.now() };
const REMIND_COOLDOWN_MS = 24 * 3600_000, EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;
const LIMIT = 2000;
const COL = { recv: 'receivables', pay: 'receivablePayments', plans: 'receivablePlans' } as const;
const col = (n: keyof typeof COL) => adminDb().collection(COL[n]);
const body = (raw: unknown) => (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
const requestIdOf = (raw: unknown) => { const r = body(raw).requestId; if (typeof r !== 'string' || !/^[A-Za-z0-9-]{16,64}$/.test(r)) throw new HttpError(400, 'invalid', 'Thiếu mã yêu cầu.'); return r; };
const notFound = () => new HttpError(404, 'not-found', 'Không tìm thấy khoản thu hoặc bạn không có quyền xem.');
const mustWrite = (c: Ctx) => { if (!RECV_WRITE_ROLES.includes(c.role)) throw new HttpError(403, 'forbidden', 'Chỉ Kế toán, Giám đốc hoặc Quản trị viên được ghi nhận thu tiền.'); };
const scopeOrThrow = (c: Ctx): RScope => { const s = recvScope(c); if (s.kind === 'none') throw new HttpError(403, 'no-scope', s.reason); return s; };

export interface RDoc {
  organizationId: string; contractId: string; contractCode: string; contractTitle: string; customerId: string; customerName: string; seq: number; label: string;
  amount: number; paidAmount: number; dueDate: string | null; lastPaidDate: string | null; ownerUid: string; ownerName: string; departmentId: string | null;
  version: number; deletedAt: Timestamp | null; createdAt: Timestamp; updatedAt: Timestamp; lastReminderAt?: Timestamp | null; reminderCount?: number;
}
export interface PDoc {
  organizationId: string; receivableId: string; contractId: string; customerName: string; amount: number; paidDate: string; method: 'transfer' | 'cash' | 'other'; reference: string; note: string;
  voided: boolean; voidReason: string; voidedByName: string; voidedAt: Timestamp | null; recordedByName: string; ownerUid: string; departmentId: string | null; createdAt: Timestamp;
}
const hist = (c: Ctx, type: string, note = '') => ({ type, note, actorUid: c.uid, actorName: c.name, at: FieldValue.serverTimestamp() });

function scoped(name: keyof typeof COL, c: Ctx): Query {
  const s = scopeOrThrow(c); let q: Query = col(name).where('organizationId', '==', c.orgId);
  if (s.kind === 'department') q = q.where('departmentId', '==', s.departmentId);
  if (s.kind === 'own') q = q.where('ownerUid', '==', s.uid);
  return q;
}
export const toDto = (id: string, d: RDoc, today: string): ReceivableDto => {
  const remaining = remainingOf(d.amount, d.paidAmount);
  return { id, contractId: d.contractId, contractCode: d.contractCode, contractTitle: d.contractTitle, customerId: d.customerId, customerName: d.customerName, seq: d.seq, label: d.label, amount: d.amount, paidAmount: d.paidAmount, remaining,
    dueDate: d.dueDate, status: receivableStatus(d.amount, d.paidAmount, d.dueDate, today), overdueDays: overdueDays(d.dueDate, remaining, today), lastPaidDate: d.lastPaidDate, ownerUid: d.ownerUid, ownerName: d.ownerName,
    departmentId: d.departmentId, version: d.version, createdAt: iso(d.createdAt) ?? '', lastReminderAt: iso(d.lastReminderAt ?? null), reminderCount: d.reminderCount ?? 0 };
};
const payDto = (id: string, d: PDoc): PaymentDto => ({ id, receivableId: d.receivableId, contractId: d.contractId, amount: d.amount, paidDate: d.paidDate, method: d.method, reference: d.reference, note: d.note, voided: d.voided,
  voidReason: d.voidReason, voidedByName: d.voidedByName, voidedAt: iso(d.voidedAt), recordedByName: d.recordedByName, createdAt: iso(d.createdAt) ?? '' });

export function summarize(items: ReceivableDto[]): ReceivableSummary {
  const aging = AGING.map(a => ({ key: a.key as string, label: a.label as string, amount: 0, count: 0 }));
  let planned = 0, paid = 0, outstanding = 0, overdue = 0, overdueCount = 0;
  for (const r of items) {
    planned += r.amount; paid += r.paidAmount; outstanding += r.remaining;
    if (r.remaining > 0) { const a = aging.find(x => x.key === agingKey(r.overdueDays))!; a.amount += r.remaining; a.count++; }
    if (r.status === 'overdue') { overdue += r.remaining; overdueCount++; }
  }
  return { planned, paid, outstanding, overdue, overdueCount, count: items.length, aging };
}
const byUrgency = (a: ReceivableDto, b: ReceivableDto) => (Number(b.status === 'overdue') - Number(a.status === 'overdue')) || (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || a.contractCode.localeCompare(b.contractCode) || a.seq - b.seq;

/** Công nợ phải thu theo phạm vi của người dùng. */
export async function listReceivables(c: Ctx) {
  const snap = await scoped('recv', c).limit(LIMIT + 1).get(), today = todayVN();
  const items = snap.docs.filter(d => !(d.data() as RDoc).deletedAt).slice(0, LIMIT).map(d => toDto(d.id, d.data() as RDoc, today)).sort(byUrgency);
  return { items, summary: summarize(items), truncated: snap.size > LIMIT, can: { write: RECV_WRITE_ROLES.includes(c.role) } };
}
/** Hợp đồng đã ký nhưng chưa có kế hoạch thu — chỉ người có quyền ghi thấy để lập kế hoạch. */
export async function pendingPlans(c: Ctx): Promise<PendingPlanDto[]> {
  if (!RECV_WRITE_ROLES.includes(c.role)) return [];
  const [cs, plans] = await Promise.all([listContracts(c), col('plans').where('organizationId', '==', c.orgId).limit(5000).get()]);
  const has = new Set(plans.docs.map(d => d.data().contractId as string));
  return cs.items.filter(k => (k.status === 'active' || k.status === 'ended') && !has.has(k.id) && k.value > 0)
    .map(k => ({ contractId: k.id, code: k.code, title: k.title, customerName: k.customerName, value: k.value, signedDate: k.signedDate, ownerName: k.ownerName })).sort((a, b) => (b.signedDate ?? '').localeCompare(a.signedDate ?? ''));
}
async function loadSignedContract(c: Ctx, contractId: string) {
  const snap = await adminDb().collection('contracts').doc(contractId).get(), d = snap.data() as Record<string, unknown> | undefined;
  if (!d || d.organizationId !== c.orgId || d.deletedAt) throw new HttpError(404, 'not-found', 'Không tìm thấy hợp đồng.');
  if (!((d.status === 'active' || d.status === 'ended') && d.signedDate)) throw new HttpError(409, 'not-signed', 'Chỉ lập kế hoạch thu cho hợp đồng đã ký.');
  return d;
}
/** Gợi ý kế hoạch thu từ lịch đợt thanh toán đã nhập khi tạo hợp đồng (Web/SEO/Tích xanh); hợp đồng nhập tay → 1 đợt 100%. */
export async function planSuggestion(c: Ctx, contractId: string) {
  mustWrite(c); const d = await loadSignedContract(c, contractId), value = Number(d.value) || 0, doc = d.doc as { kind?: string; content?: Record<string, unknown> } | null | undefined;
  let list;
  const cu = d.doc as { kind?: string; installments?: unknown } | null | undefined;
  if (cu?.kind === 'custom' && Array.isArray(cu.installments) && cu.installments.length) list = cu.installments as never; else if (doc?.content && doc.kind === 'seo') list = seoInstallments(doc.content as never); else if (doc?.content && doc.kind === 'web') list = webInstallments(doc.content as never); else if (doc?.content && doc.kind === 'tick') list = tickInstallments(doc.content as never);
  const rows = list ? seoSchedule(value, list) : [{ index: 1, percent: 100, amount: value, condition: 'theo hợp đồng' }];
  const existing = await col('plans').doc(`${c.orgId}_${contractId}`).get();
  return { contractId, code: String(d.code ?? ''), title: String(d.title ?? ''), customerName: String(d.customerName ?? ''), value, signedDate: (d.signedDate as string) ?? null, hasPlan: existing.exists, items: suggestPlan(rows, (d.signedDate as string) ?? null) };
}
export async function createPlan(c: Ctx, contractId: string, raw: unknown) {
  mustWrite(c); const d = await loadSignedContract(c, contractId), p = parsePlan(raw, Number(d.value) || 0);
  if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  const db = adminDb(), planRef = col('plans').doc(`${c.orgId}_${contractId}`), cref = db.collection('contracts').doc(contractId), items: PlanItem[] = p.value;
  await db.runTransaction(async tx => {
    const [plan, cur] = await Promise.all([tx.get(planRef), tx.get(cref)]); const cd = cur.data() as Record<string, unknown> | undefined;
    if (plan.exists) throw new HttpError(409, 'exists', 'Hợp đồng này đã có kế hoạch thu.');
    if (!cd || cd.organizationId !== c.orgId || Number(cd.value) !== Number(d.value) || cd.deletedAt) throw new HttpError(409, 'changed', 'Hợp đồng vừa được thay đổi. Vui lòng tải lại.');
    const now = Timestamp.now();
    tx.set(planRef, { organizationId: c.orgId, contractId, itemCount: items.length, total: Number(d.value), createdBy: c.uid, createdByName: c.name, createdAt: now });
    items.forEach((it, i) => {
      const ref = col('recv').doc();
      tx.set(ref, { organizationId: c.orgId, contractId, contractCode: String(d.code ?? ''), contractTitle: String(d.title ?? ''), customerId: String(d.customerId ?? ''), customerName: String(d.customerName ?? ''), seq: i + 1, label: it.label, amount: it.amount,
        paidAmount: 0, dueDate: it.dueDate, lastPaidDate: null, ownerUid: String(d.ownerUid ?? ''), ownerName: String(d.ownerName ?? ''), departmentId: (d.departmentId as string | null) ?? null, version: 1, deletedAt: null, createdAt: now, updatedAt: now });
      tx.set(ref.collection('history').doc(), hist(c, 'created', `Lập kế hoạch thu: ${it.label} — ${it.amount.toLocaleString('vi-VN')} ₫, hạn ${it.dueDate}`));
    });
  });
  return { contractId, count: items.length };
}

async function loadRecv(c: Ctx, id: string) {
  const s = scopeOrThrow(c), snap = await col('recv').doc(id).get(), d = snap.data() as RDoc | undefined;
  if (!d || d.organizationId !== c.orgId || d.deletedAt || !inRecvScope(s, d)) throw notFound();
  return d;
}
export async function receivableDetail(c: Ctx, id: string) {
  const d = await loadRecv(c, id), [pays, hs] = await Promise.all([col('pay').where('organizationId', '==', c.orgId).where('receivableId', '==', id).get(), col('recv').doc(id).collection('history').get()]);
  const payments = pays.docs.map(x => payDto(x.id, x.data() as PDoc)).sort((a, b) => b.paidDate.localeCompare(a.paidDate) || b.createdAt.localeCompare(a.createdAt));
  const history: ReceivableHistoryDto[] = hs.docs.map(x => { const v = x.data(); return { id: x.id, type: v.type as string, note: (v.note ?? '') as string, actorName: (v.actorName ?? '') as string, at: iso(v.at) }; }).sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
  return { receivable: toDto(id, d, todayVN()), payments, history };
}
export async function setDueDate(c: Ctx, id: string, raw: unknown) {
  mustWrite(c); const p = parseDueDate(raw); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  const version = Number(body(raw).version), ref = col('recv').doc(id);
  await adminDb().runTransaction(async tx => {
    const snap = await tx.get(ref), d = snap.data() as RDoc | undefined;
    if (!d || d.organizationId !== c.orgId || d.deletedAt) throw notFound();
    if (d.version !== version) throw new HttpError(409, 'conflict', 'Khoản thu vừa được người khác cập nhật. Vui lòng tải lại.');
    if (d.paidAmount >= d.amount) throw new HttpError(409, 'paid', 'Khoản thu đã thu đủ, không đổi hạn.');
    tx.update(ref, { dueDate: p.value, version: d.version + 1, updatedAt: FieldValue.serverTimestamp() });
    tx.set(ref.collection('history').doc(), hist(c, 'due-date', `Đổi hạn thu: ${d.dueDate ?? '—'} → ${p.value}`));
  });
  return { id };
}
/** Ghi nhận một lần thu. Idempotent theo requestId (bấm đúp/gửi lại không tạo khoản trùng). */
export async function recordPayment(c: Ctx, id: string, raw: unknown) {
  mustWrite(c); const rid = requestIdOf(raw), db = adminDb(), ref = col('recv').doc(id), pref = col('pay').doc(`${c.uid.slice(0, 10)}_${rid}`), today = todayVN();
  return db.runTransaction(async tx => {
    const [snap, dup] = await Promise.all([tx.get(ref), tx.get(pref)]), d = snap.data() as RDoc | undefined;
    if (dup.exists) return { id: pref.id, duplicate: true };
    if (!d || d.organizationId !== c.orgId || d.deletedAt) throw notFound();
    const p = parsePayment(raw, remainingOf(d.amount, d.paidAmount), today); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
    const v = p.value, now = Timestamp.now();
    tx.set(pref, { organizationId: c.orgId, receivableId: id, contractId: d.contractId, customerName: d.customerName, amount: v.amount, paidDate: v.paidDate, method: v.method, reference: v.reference, note: v.note,
      voided: false, voidReason: '', voidedBy: null, voidedByName: '', voidedAt: null, recordedBy: c.uid, recordedByName: c.name, ownerUid: d.ownerUid, departmentId: d.departmentId, createdAt: now });
    tx.update(ref, { paidAmount: d.paidAmount + v.amount, lastPaidDate: !d.lastPaidDate || v.paidDate > d.lastPaidDate ? v.paidDate : d.lastPaidDate, version: d.version + 1, updatedAt: now });
    tx.set(ref.collection('history').doc(), hist(c, 'payment', `Ghi nhận thu ${v.amount.toLocaleString('vi-VN')} ₫ ngày ${v.paidDate}${v.reference ? ` (${v.reference})` : ''}`));
    return { id: pref.id, duplicate: false };
  });
}
/** Hủy một lần thu (nhập nhầm). Không xóa: giữ bản ghi, đánh dấu hủy + lý do + người hủy, trừ lại số đã thu. */
export async function voidPayment(c: Ctx, paymentId: string, raw: unknown) {
  mustWrite(c); const p = parseVoid(raw); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  const db = adminDb(), pref = col('pay').doc(paymentId);
  return db.runTransaction(async tx => {
    const ps = await tx.get(pref), pd = ps.data() as PDoc | undefined;
    if (!pd || pd.organizationId !== c.orgId) throw notFound();
    const rref = col('recv').doc(pd.receivableId), rs = await tx.get(rref), rd = rs.data() as RDoc | undefined;
    if (!rd || rd.organizationId !== c.orgId) throw notFound();
    if (pd.voided) throw new HttpError(409, 'voided', 'Khoản thu này đã được hủy trước đó.');
    const now = Timestamp.now(), paid = Math.max(0, rd.paidAmount - pd.amount);
    tx.update(pref, { voided: true, voidReason: p.value, voidedBy: c.uid, voidedByName: c.name, voidedAt: now });
    tx.update(rref, { paidAmount: paid, version: rd.version + 1, updatedAt: now });
    tx.set(rref.collection('history').doc(), hist(c, 'void', `Hủy khoản thu ${pd.amount.toLocaleString('vi-VN')} ₫ ngày ${pd.paidDate}. Lý do: ${p.value}`));
    return { id: paymentId };
  });
}
/** Các lần thu (chưa hủy) trong phạm vi — dùng cho báo cáo. */
export async function listPaymentsInScope(c: Ctx) {
  const snap = await scoped('pay', c).limit(LIMIT * 2 + 1).get();
  const items = snap.docs.map(d => ({ id: d.id, ...(d.data() as PDoc) })).filter(d => !d.voided).slice(0, LIMIT * 2);
  return { items, truncated: snap.size > LIMIT * 2 };
}

/** Soạn sẵn email nhắc nợ (chỉ người có quyền ghi). Người nhận mặc định = email khách hàng (nếu có). */
export async function reminderPreview(c: Ctx, id: string) {
  mustWrite(c); const d = await loadRecv(c, id), remaining = remainingOf(d.amount, d.paidAmount);
  if (remaining <= 0) throw new HttpError(409, 'paid', 'Khoản thu đã thu đủ, không cần nhắc.');
  const [cus, co] = await Promise.all([adminDb().doc(`customers/${d.customerId}`).get(), getCompany(c.orgId)]);
  const od = overdueDays(d.dueDate, remaining, todayVN(new Date(deps.now()))), email = String((cus.data() as { email?: string } | undefined)?.email ?? '');
  const m = reminderEmail({ customerName: d.customerName, contractCode: d.contractCode, label: d.label, remaining, dueDate: d.dueDate, overdueDays: od, qrUrl: qrImageUrl(co?.bankName ?? '', co?.bankAccount ?? '', remaining), seller: { name: co?.name ?? '', address: co?.address ?? '', phone: co?.phone ?? '', email: co?.email ?? '', bankName: co?.bankName ?? '', bankAccount: co?.bankAccount ?? '', bankHolder: co?.bankHolder ?? '' } });
  return { to: email, subject: m.subject, html: m.html, lastReminderAt: iso(d.lastReminderAt ?? null), reminderCount: d.reminderCount ?? 0 };
}
/** Gửi email nhắc nợ. Chặn gửi lặp trong 24 giờ; ghi lịch sử. Lỗi gửi → không đổi dữ liệu. */
export async function sendReminder(c: Ctx, id: string, raw: unknown) {
  mustWrite(c); const to = String(body(raw).to ?? '').trim();
  if (!EMAIL.test(to) || to.length > 200) throw new HttpError(400, 'invalid', 'Email người nhận không hợp lệ.');
  const mailer = deps.mailer(), pv = await reminderPreview(c, id), now = deps.now();
  const d = await loadRecv(c, id), last = d.lastReminderAt?.toMillis() ?? 0;
  if (now - last < REMIND_COOLDOWN_MS) throw new HttpError(409, 'too-soon', 'Khoản này vừa được nhắc trong 24 giờ qua.');
  await mailer.send({ to, toName: d.customerName, subject: pv.subject, html: pv.html });
  const ref = col('recv').doc(id);
  await adminDb().runTransaction(async tx => {
    const s = await tx.get(ref), cur = s.data() as RDoc | undefined; if (!cur) throw notFound();
    tx.update(ref, { lastReminderAt: Timestamp.fromMillis(now), reminderCount: (cur.reminderCount ?? 0) + 1 });
    tx.set(ref.collection('history').doc(), hist(c, 'reminder', `Gửi email nhắc nợ tới ${to}`));
  });
  return { sent: true };
}
