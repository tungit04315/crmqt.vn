// Ghi dữ liệu Lead ở máy chủ: kiểm quyền, chuẩn hóa SĐT/email, chống trùng, ghi lịch sử trong cùng transaction.
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { adminDb } from './firebase-admin';
import { HttpError } from './errors';
import type { Ctx } from './auth';
import { loadKnown } from './lead-io';
import { assertCustomerAccess } from './customer-access';
import { checkRow, normEmail, normPhone, type LeadRow } from '../lead-import-core';
import { CARE_TYPES, LEAD_WRITE_ROLES, canAccessLead, canManageLead, canMoveStatus, canReceiveLead, type CareType } from '../lead-core';
import { LEAD_STATUS, type LeadStatus } from '../../types/lead';
import { emptyCustomer } from '../../types/customer';

const FIELDS = { name: 'Tên khách hàng / doanh nghiệp', contactName: 'Người liên hệ', phone: 'Số điện thoại', email: 'Email', website: 'Website', industry: 'Ngành nghề', need: 'Nhu cầu', interest: 'Sản phẩm / dịch vụ quan tâm', source: 'Nguồn', note: 'Ghi chú' } as const;
type Field = keyof typeof FIELDS;
interface Change { field: string; label: string; from: string; to: string }

const body = (raw: unknown) => (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const leadRef = (id: string) => {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw new HttpError(404, 'not-found', 'Không tìm thấy Lead.');
  return adminDb().doc(`leads/${id}`);
};
const requireWriter = (c: Ctx) => { if (!LEAD_WRITE_ROLES.includes(c.role)) throw new HttpError(403, 'forbidden', 'Bạn không có quyền thao tác Lead.'); };
const entry = (c: Ctx, type: string, changes: Change[] = [], note = '') => ({ type, changes, note, actorUid: c.uid, actorName: c.name, at: FieldValue.serverTimestamp() });

/** Lead phải tồn tại, cùng công ty, chưa xóa và nằm trong phạm vi của người dùng. */
function checkLead(c: Ctx, d: FirebaseFirestore.DocumentData | undefined) {
  if (!d || d.organizationId !== c.orgId || d.deletedAt || !canAccessLead(c, { ownerUid: d.ownerUid, departmentId: d.departmentId ?? null }))
    throw new HttpError(404, 'not-found', 'Không tìm thấy Lead hoặc bạn không có quyền.');
  return d;
}
const notConverted = (d: FirebaseFirestore.DocumentData) => { if (d.status === 'converted') throw new HttpError(409, 'converted', 'Lead đã chuyển đổi thành khách hàng, không thể thay đổi.'); };

function parseLead(raw: unknown): Record<Field, string> {
  const b = body(raw), row = { ownerEmail: '' } as LeadRow;
  for (const k of Object.keys(FIELDS) as Field[]) row[k] = str(b[k]);
  if (!row.name) throw new HttpError(400, 'invalid', 'Vui lòng nhập tên khách hàng / doanh nghiệp.');
  const r = checkRow(row);
  if (!r.ok) throw new HttpError(400, 'invalid', r.error);
  return Object.fromEntries(Object.keys(FIELDS).map(k => [k, r.value[k as Field]])) as Record<Field, string>;
}
async function assertNoDuplicate(c: Ctx, phone: string, email: string, excludeId?: string) {
  const known = await loadKnown(c.orgId, excludeId);
  const hit = (phone ? known.phones.get(phone) : undefined) ?? (email ? known.emails.get(email) : undefined);
  if (hit) throw new HttpError(409, 'duplicate', `Trùng số điện thoại hoặc email với ${hit.kind} ${hit.code} – ${hit.name}.`);
}

export async function createLead(c: Ctx, raw: unknown) {
  requireWriter(c);
  const v = parseLead(raw), b = body(raw), requestId = str(b.requestId);
  if (!/^[A-Za-z0-9-]{16,64}$/.test(requestId)) throw new HttpError(400, 'invalid', 'Thiếu mã yêu cầu.');
  const db = adminDb(), ref = db.doc(`leads/${c.uid.slice(0, 10)}_${requestId}`), counter = db.doc(`counters/${c.orgId}_lead`);
  if ((await ref.get()).exists) return { id: ref.id }; // gửi lại cùng yêu cầu: không tạo trùng, không tự báo trùng với chính nó
  if (b.allowDuplicate !== true) await assertNoDuplicate(c, v.phone, v.email);
  return db.runTransaction(async tx => {
    const [ex, cn] = await Promise.all([tx.get(ref), tx.get(counter)]);
    if (ex.exists) return { id: ref.id };
    const n = ((cn.data()?.value as number | undefined) ?? 0) + 1;
    tx.set(counter, { value: n });
    tx.set(ref, { ...v, code: `LD${String(n).padStart(5, '0')}`, organizationId: c.orgId, status: 'new', ownerUid: c.uid, ownerName: c.name, departmentId: c.departmentId,
      convertedCustomerId: null, createdBy: c.uid, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), deletedAt: null });
    tx.set(ref.collection('history').doc(), entry(c, 'created'));
    return { id: ref.id };
  });
}

export async function updateLead(c: Ctx, id: string, raw: unknown) {
  requireWriter(c);
  const v = parseLead(raw), b = body(raw), ref = leadRef(id);
  const cur = checkLead(c, (await ref.get()).data());
  // Chỉ kiểm tra trùng khi SĐT / email thật sự đổi, để Lead trùng từ trước vẫn sửa được thông tin khác
  const phone = v.phone !== normPhone(String(cur.phone ?? '')) ? v.phone : '', email = v.email !== normEmail(String(cur.email ?? '')) ? v.email : '';
  if ((phone || email) && b.allowDuplicate !== true) await assertNoDuplicate(c, phone, email, id);
  return adminDb().runTransaction(async tx => {
    const d = checkLead(c, (await tx.get(ref)).data()); notConverted(d);
    // Chống ghi đè khi hai người cùng sửa
    if ((d.updatedAt?.toMillis?.() ?? 0) !== b.expectedUpdatedAt) throw new HttpError(409, 'stale', 'Lead vừa được người khác cập nhật. Hãy tải lại trang rồi sửa.');
    const changes = (Object.keys(FIELDS) as Field[]).filter(k => String(d[k] ?? '') !== v[k]).map(k => ({ field: k, label: FIELDS[k], from: String(d[k] ?? ''), to: v[k] }));
    if (changes.length) {
      tx.update(ref, { ...v, updatedAt: FieldValue.serverTimestamp() });
      tx.set(ref.collection('history').doc(), entry(c, 'updated', changes));
    }
    return { id };
  });
}

export async function setLeadStatus(c: Ctx, id: string, raw: unknown) {
  requireWriter(c);
  const to = str(body(raw).status) as LeadStatus, ref = leadRef(id);
  return adminDb().runTransaction(async tx => {
    const d = checkLead(c, (await tx.get(ref)).data()), from = d.status as LeadStatus;
    if (!canMoveStatus(from, to)) throw new HttpError(409, 'bad-status', 'Không thể chuyển sang trạng thái này. Hãy tải lại trang.');
    tx.update(ref, { status: to, updatedAt: FieldValue.serverTimestamp() });
    tx.set(ref.collection('history').doc(), entry(c, 'status', [{ field: 'status', label: 'Trạng thái', from: LEAD_STATUS[from], to: LEAD_STATUS[to] }]));
    return { id };
  });
}

const userOf = (uid: string, d: FirebaseFirestore.DocumentData) => ({ uid, name: (d.displayName || d.email || uid) as string, role: String(d.role ?? ''), status: String(d.status ?? ''), departmentId: (d.departmentId ?? null) as string | null });

export async function listLeadAssignees(c: Ctx) {
  if (!LEAD_WRITE_ROLES.includes(c.role) || c.role === 'sales') return { users: [] };
  const snap = await adminDb().collection('users').where('organizationId', '==', c.orgId).get();
  return { users: snap.docs.map(u => userOf(u.id, u.data())).filter(u => canReceiveLead(c, u)).map(u => ({ uid: u.uid, name: u.name })).sort((a, b) => a.name.localeCompare(b.name, 'vi')) };
}

export async function assignLead(c: Ctx, id: string, raw: unknown) {
  requireWriter(c);
  const b = body(raw), ownerUid = str(b.ownerUid), note = str(b.note).slice(0, 500), ref = leadRef(id);
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(ownerUid)) throw new HttpError(400, 'invalid', 'Vui lòng chọn người nhận.');
  const userRef = adminDb().doc(`users/${ownerUid}`);
  return adminDb().runTransaction(async tx => {
    const [ls, us] = [await tx.get(ref), await tx.get(userRef)];
    const d = checkLead(c, ls.data()); notConverted(d);
    if (!canManageLead(c, { ownerUid: d.ownerUid, departmentId: d.departmentId ?? null })) throw new HttpError(403, 'forbidden', 'Bạn không có quyền giao lại Lead.');
    const u = us.data();
    if (!u || u.organizationId !== c.orgId || !canReceiveLead(c, userOf(ownerUid, u))) throw new HttpError(403, 'forbidden', 'Không thể giao Lead cho người này.');
    if (d.ownerUid === ownerUid) return { id };
    const t = userOf(ownerUid, u);
    tx.update(ref, { ownerUid, ownerName: t.name, departmentId: t.departmentId, updatedAt: FieldValue.serverTimestamp() });
    tx.set(ref.collection('history').doc(), entry(c, 'assigned', [{ field: 'ownerUid', label: 'Người phụ trách', from: String(d.ownerName ?? ''), to: t.name }], note));
    return { id };
  });
}

export async function deleteLead(c: Ctx, id: string) {
  requireWriter(c);
  const ref = leadRef(id);
  return adminDb().runTransaction(async tx => {
    const d = checkLead(c, (await tx.get(ref)).data()); notConverted(d);
    if (!canManageLead(c, { ownerUid: d.ownerUid, departmentId: d.departmentId ?? null })) throw new HttpError(403, 'forbidden', 'Bạn không có quyền xóa Lead.');
    // Xóa mềm: giữ dữ liệu và lịch sử để khôi phục khi cần
    tx.update(ref, { deletedAt: FieldValue.serverTimestamp(), deletedBy: c.uid, updatedAt: FieldValue.serverTimestamp() });
    return { id };
  });
}

export async function addLeadCare(c: Ctx, id: string, raw: unknown) {
  requireWriter(c);
  const b = body(raw), type = str(b.type), content = str(b.content), requestId = str(b.requestId), ref = leadRef(id);
  if (!Object.hasOwn(CARE_TYPES, type)) throw new HttpError(400, 'invalid', 'Loại chăm sóc không hợp lệ.');
  if (!content || content.length > 2000) throw new HttpError(400, 'invalid', 'Nội dung cần từ 1 đến 2.000 ký tự.');
  if (!/^[A-Za-z0-9-]{16,64}$/.test(requestId)) throw new HttpError(400, 'invalid', 'Thiếu mã yêu cầu.');
  return adminDb().runTransaction(async tx => {
    checkLead(c, (await tx.get(ref)).data());
    tx.set(ref.collection('history').doc(`${c.uid.slice(0, 10)}_${requestId}`), entry(c, type as CareType, [], content));
    return { id };
  });
}

export async function listLeadHistory(c: Ctx, id: string) {
  const ref = leadRef(id);
  checkLead(c, (await ref.get()).data());
  const snap = await ref.collection('history').orderBy('at', 'desc').limit(200).get();
  return { items: snap.docs.map(h => { const v = h.data(); return { id: h.id, type: v.type as string, changes: (v.changes ?? []) as Change[], note: (v.note ?? '') as string, actorName: (v.actorName ?? '') as string, at: v.at instanceof Timestamp ? v.at.toDate().toISOString() : '' }; }) };
}

/** Chuyển đổi Lead: tạo khách hàng (hoặc liên kết khách có sẵn) + người liên hệ, giữ lại Lead để truy vết. */
export async function convertLead(c: Ctx, id: string, raw: unknown) {
  requireWriter(c);
  const existingId = str(body(raw).existingId), db = adminDb(), ref = leadRef(id);
  const lead = checkLead(c, (await ref.get()).data()); notConverted(lead);
  const phone = normPhone(String(lead.phone ?? '')), email = normEmail(String(lead.email ?? ''));
  if (existingId) {
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(existingId)) throw new HttpError(400, 'invalid', 'Khách hàng không hợp lệ.');
    await assertCustomerAccess(c, existingId);
  } else {
    const all = await db.collection('customers').where('organizationId', '==', c.orgId).get();
    const hit = all.docs.find(x => { const v = x.data(); return !v.deletedAt && ((!!phone && normPhone(String(v.phone ?? '')) === phone) || (!!email && normEmail(String(v.email ?? '')) === email)); });
    if (hit) return { duplicate: { id: hit.id, code: String(hit.data().code ?? ''), name: String(hit.data().name ?? '') } };
  }
  const custRef = existingId ? db.doc(`customers/${existingId}`) : db.collection('customers').doc();
  const counter = db.doc(`counters/${c.orgId}_customer`), ownerRef = db.doc(`users/${lead.ownerUid}`);
  return db.runTransaction(async tx => {
    const d = checkLead(c, (await tx.get(ref)).data()); notConverted(d);
    if (d.status !== 'qualified') throw new HttpError(409, 'bad-status', 'Chỉ chuyển đổi được Lead đã xác minh.');
    const cust = await tx.get(custRef), cn = await tx.get(counter), owner = await tx.get(ownerRef);
    const contacts = existingId ? (await tx.get(db.collection('contacts').where('customerId', '==', existingId))).docs : [];
    if (existingId && (!cust.exists || cust.data()?.organizationId !== c.orgId || cust.data()?.deletedAt)) throw new HttpError(404, 'no-customer', 'Khách hàng không tồn tại.');
    const contactName = String(d.contactName ?? ''), dPhone = normPhone(String(d.phone ?? '')), dEmail = normEmail(String(d.email ?? ''));
    const addContact = !!contactName && !contacts.some(x => { const v = x.data(); return !v.deletedAt && v.name === contactName && ((!!dPhone && normPhone(String(v.phone ?? '')) === dPhone) || (!!dEmail && normEmail(String(v.email ?? '')) === dEmail) || (!dPhone && !dEmail)); });
    if (!existingId) {
      const n = ((cn.data()?.value as number | undefined) ?? 0) + 1;
      tx.set(counter, { value: n });
      // Phòng ban đi theo Lead / người phụ trách, KHÔNG phụ thuộc ai là người bấm chuyển đổi
      const departmentId = (d.departmentId ?? owner.data()?.departmentId ?? null) as string | null;
      tx.set(custRef, { ...emptyCustomer, name: d.name, companyName: d.name, phone: dPhone, email: dEmail, website: d.website ?? '', industry: d.industry ?? '', source: d.source ?? '', note: d.need ?? '',
        code: `KH${String(n).padStart(5, '0')}`, organizationId: c.orgId, ownerUid: d.ownerUid, ownerName: d.ownerName, departmentId,
        createdBy: c.uid, updatedBy: c.uid, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), deletedAt: null });
    }
    if (addContact) tx.set(db.collection('contacts').doc(), { organizationId: c.orgId, customerId: custRef.id, name: contactName, position: '', department: '',
      phone: dPhone, email: dEmail, role: 'Liên hệ thông thường', isPrimary: !existingId, note: '', createdBy: c.uid, createdAt: FieldValue.serverTimestamp(), deletedAt: null });
    tx.update(ref, { status: 'converted', convertedCustomerId: custRef.id, convertedBy: c.uid, convertedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
    tx.set(ref.collection('history').doc(), entry(c, 'converted'));
    return { customerId: custRef.id };
  });
}
