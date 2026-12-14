// Hồ sơ nhân sự + ngân hàng. Số tài khoản / CCCD mã hóa khi lưu, mặc định chỉ trả bản che; xem bản đầy đủ phải gọi `revealField` (ghi nhật ký `hrAudit`).
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from './firebase-admin';
import { HttpError } from './errors';
import type { Ctx } from './auth';
import { decryptField, encryptField } from './field-crypto';
import { BANKS } from '../vietqr-core';
import { hrFull, hrScope, last4, maskNumber, parseEmployee, type EmployeeInput } from '../hr-core';

export interface EmployeeDto {
  id: string; code: string; fullName: string; kind: string; uid: string | null; departmentId: string | null; departmentName: string; title: string | null; workStatus: string; startDate: string | null; endDate: string | null; phone: string | null; contractType: string | null;
  /** Chỉ có khi người xem được phép (toàn quyền / kế toán / chính chủ). */
  detail?: { gender: string | null; dob: string | null; personalEmail: string | null; address: string | null; emergencyName: string | null; emergencyPhone: string | null; taxCode: string | null; insuranceNo: string | null; bankBin: string | null; bankName: string | null; accountHolder: string | null; accountMasked: string; cccdMasked: string };
  editable: boolean;
}
const col = () => adminDb().collection('employees');
const audit = (c: Ctx, employeeId: string, action: string, detail: Record<string, unknown>) => adminDb().collection('hrAudit').doc().set({ organizationId: c.orgId, employeeId, actorUid: c.uid, actorName: c.name, action, detail, at: FieldValue.serverTimestamp() });
const deptNames = async (orgId: string) => new Map((await adminDb().collection('departments').where('organizationId', '==', orgId).get()).docs.map(d => [d.id, (d.data().name ?? d.id) as string]));

function dto(c: Ctx, id: string, d: FirebaseFirestore.DocumentData, depts: Map<string, string>): EmployeeDto {
  const sc = hrScope(c.role), own = d.uid && d.uid === c.uid, sees = sc === 'full' || sc === 'finance' || own;
  const bank = BANKS.find(b => b.bin === d.bankBin);
  return { id, code: d.code ?? '', fullName: d.fullName ?? '', kind: d.kind ?? 'staff', uid: d.uid ?? null, departmentId: d.departmentId ?? null, departmentName: d.departmentId ? depts.get(d.departmentId) ?? '' : '', title: d.title ?? null, workStatus: d.workStatus ?? 'working',
    startDate: d.startDate ?? null, endDate: d.endDate ?? null, phone: d.phone ?? null, contractType: d.contractType ?? null, editable: sc === 'full',
    ...(sees ? { detail: { gender: d.gender ?? null, dob: d.dob ?? null, personalEmail: d.personalEmail ?? null, address: d.address ?? null, emergencyName: d.emergencyName ?? null, emergencyPhone: d.emergencyPhone ?? null, taxCode: d.taxCode ?? null, insuranceNo: d.insuranceNo ?? null,
      bankBin: d.bankBin ?? null, bankName: bank?.name ?? null, accountHolder: d.accountHolder ?? null, accountMasked: maskNumber(d.accountLast4), cccdMasked: maskNumber(d.cccdLast4) } } : {}) };
}
const canSee = (c: Ctx, d: FirebaseFirestore.DocumentData) => { const sc = hrScope(c.role); return sc === 'full' || sc === 'finance' || (sc === 'dept' && !!c.departmentId && d.departmentId === c.departmentId) || (!!d.uid && d.uid === c.uid); };

export async function listEmployees(c: Ctx) {
  const [snap, depts] = await Promise.all([col().where('organizationId', '==', c.orgId).get(), deptNames(c.orgId)]);
  const items = snap.docs.filter(d => canSee(c, d.data())).map(d => dto(c, d.id, d.data(), depts)).sort((a, b) => a.code.localeCompare(b.code));
  return { items, canCreate: hrFull(c.role), scope: hrScope(c.role) };
}
export async function getEmployee(c: Ctx, id: string) {
  const s = await col().doc(id).get(), d = s.data();
  if (!d || d.organizationId !== c.orgId || !canSee(c, d)) throw new HttpError(404, 'not-found', 'Không tìm thấy hồ sơ.');
  return dto(c, id, d, await deptNames(c.orgId));
}
export async function hrMeta(c: Ctx) {
  if (!hrFull(c.role)) throw new HttpError(403, 'forbidden', 'Không có quyền.');
  const [depts, users, emps] = await Promise.all([deptNames(c.orgId), adminDb().collection('users').where('organizationId', '==', c.orgId).get(), col().where('organizationId', '==', c.orgId).get()]);
  const linked = new Set(emps.docs.map(d => d.data().uid).filter(Boolean));
  return { departments: [...depts].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'vi')), banks: BANKS.map(b => ({ bin: b.bin, name: b.name })),
    freeUsers: users.docs.filter(u => !linked.has(u.id) && u.data().status !== 'inactive').map(u => ({ uid: u.id, name: (u.data().displayName ?? u.data().email ?? u.id) as string })) };
}
async function checkRefs(c: Ctx, v: Partial<EmployeeInput>, selfId: string | null) {
  if (v.departmentId && (await adminDb().doc(`departments/${v.departmentId}`).get()).data()?.organizationId !== c.orgId) throw new HttpError(400, 'invalid', 'Phòng ban không tồn tại.');
  if (v.uid) {
    const u = (await adminDb().doc(`users/${v.uid}`).get()).data();
    if (!u || u.organizationId !== c.orgId) throw new HttpError(400, 'invalid', 'Tài khoản CRM không tồn tại.');
    const dup = (await col().where('organizationId', '==', c.orgId).where('uid', '==', v.uid).get()).docs.find(d => d.id !== selfId);
    if (dup) throw new HttpError(409, 'duplicate', 'Tài khoản này đã được liên kết với hồ sơ khác.');
  }
}
const secret = (v: Partial<EmployeeInput>) => {
  const o: Record<string, unknown> = {};
  if (v.account !== undefined) { o.accountEnc = v.account ? encryptField(v.account) : null; o.accountLast4 = v.account ? last4(v.account) : null; }
  if (v.cccd !== undefined) { o.cccdEnc = v.cccd ? encryptField(v.cccd) : null; o.cccdLast4 = v.cccd ? last4(v.cccd) : null; }
  return o;
};
const plain = (v: Partial<EmployeeInput>) => { const { account: _a, cccd: _c, ...rest } = v; void _a; void _c; return rest; };

export async function createEmployee(c: Ctx, raw: unknown) {
  if (!hrFull(c.role)) throw new HttpError(403, 'forbidden', 'Chỉ Quản trị viên hoặc Giám đốc được tạo hồ sơ nhân sự.');
  const b = raw as { requestId?: unknown }, rid = typeof b?.requestId === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(b.requestId) ? b.requestId : null;
  if (!rid) throw new HttpError(400, 'invalid', 'Thiếu mã yêu cầu.');
  const p = parseEmployee(raw); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  const v = { kind: 'staff' as const, workStatus: 'working' as const, ...p.value };
  if (v.kind === 'collaborator' && v.uid) throw new HttpError(400, 'invalid', 'Cộng tác viên không có tài khoản CRM.');
  await checkRefs(c, v, null);
  const enc = secret(v), db = adminDb(), ref = col().doc(`${c.uid.slice(0, 10)}_${rid}`), counter = db.doc(`counters/${c.orgId}_employee`);
  const id = await db.runTransaction(async tx => {
    const [ex, cn] = await Promise.all([tx.get(ref), tx.get(counter)]);
    if (ex.exists) return ref.id;
    const n = ((cn.data()?.value as number | undefined) ?? 0) + 1, now = FieldValue.serverTimestamp();
    tx.set(counter, { value: n });
    tx.set(ref, { organizationId: c.orgId, code: `NV${String(n).padStart(4, '0')}`, ...plain(v), ...enc, createdBy: c.uid, createdAt: now, updatedAt: now });
    return ref.id;
  });
  await audit(c, id, 'create', { fields: Object.keys(v).filter(k => k !== 'account' && k !== 'cccd'), account: !!v.account, cccd: !!v.cccd });
  return { id };
}
export async function updateEmployee(c: Ctx, id: string, raw: unknown) {
  if (!hrFull(c.role)) throw new HttpError(403, 'forbidden', 'Chỉ Quản trị viên hoặc Giám đốc được sửa hồ sơ nhân sự.');
  const ref = col().doc(id), d = (await ref.get()).data();
  if (!d || d.organizationId !== c.orgId) throw new HttpError(404, 'not-found', 'Không tìm thấy hồ sơ.');
  const p = parseEmployee(raw, true); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  const v = p.value;
  if ((v.kind ?? d.kind) === 'collaborator' && (v.uid !== undefined ? v.uid : d.uid)) throw new HttpError(400, 'invalid', 'Cộng tác viên không có tài khoản CRM.');
  await checkRefs(c, v, id);
  const changed = Object.keys(plain(v)).filter(k => (d as Record<string, unknown>)[k] !== (v as Record<string, unknown>)[k] && !((d as Record<string, unknown>)[k] == null && (v as Record<string, unknown>)[k] == null));
  await ref.update({ ...plain(v), ...secret(v), updatedAt: FieldValue.serverTimestamp() });
  await audit(c, id, 'update', { fields: changed, account: v.account !== undefined, cccd: v.cccd !== undefined });
  return { ok: true };
}
/** Tạo hồ sơ cho mọi tài khoản đang hoạt động chưa có hồ sơ (một lần để khởi tạo). */
export async function importUsers(c: Ctx) {
  if (!hrFull(c.role)) throw new HttpError(403, 'forbidden', 'Không có quyền.');
  const db = adminDb(), [users, emps] = await Promise.all([db.collection('users').where('organizationId', '==', c.orgId).get(), col().where('organizationId', '==', c.orgId).get()]);
  const linked = new Set(emps.docs.map(d => d.data().uid).filter(Boolean)), todo = users.docs.filter(u => !linked.has(u.id) && u.data().status !== 'inactive');
  const counter = db.doc(`counters/${c.orgId}_employee`);
  const created = await db.runTransaction(async tx => {
    const cn = await tx.get(counter); let n = (cn.data()?.value as number | undefined) ?? 0; const now = FieldValue.serverTimestamp();
    for (const u of todo) { const x = u.data(); n++; tx.set(col().doc(`u_${u.id}`), { organizationId: c.orgId, code: `NV${String(n).padStart(4, '0')}`, fullName: x.displayName ?? x.email ?? u.id, kind: 'staff', uid: u.id, departmentId: x.departmentId ?? null, title: x.position ?? null, workStatus: 'working', phone: x.phoneNumber ?? null, personalEmail: null, createdBy: c.uid, createdAt: now, updatedAt: now }); }
    tx.set(counter, { value: n }); return todo.length;
  });
  await audit(c, '*', 'import-users', { created });
  return { created };
}
export async function revealField(c: Ctx, id: string, field: unknown) {
  if (field !== 'account' && field !== 'cccd') throw new HttpError(400, 'invalid', 'Trường không hợp lệ.');
  const d = (await col().doc(id).get()).data();
  if (!d || d.organizationId !== c.orgId) throw new HttpError(404, 'not-found', 'Không tìm thấy hồ sơ.');
  const own = !!d.uid && d.uid === c.uid, sc = hrScope(c.role);
  if (!(own || sc === 'full' || (sc === 'finance' && field === 'account'))) throw new HttpError(403, 'forbidden', 'Bạn không có quyền xem thông tin này.');
  const enc = (field === 'account' ? d.accountEnc : d.cccdEnc) as string | null | undefined;
  if (!enc) return { value: '' };
  const value = decryptField(enc);
  await audit(c, id, 'reveal', { field });
  return { value };
}
export async function listAudit(c: Ctx, id: string) {
  if (!hrFull(c.role)) throw new HttpError(403, 'forbidden', 'Không có quyền.');
  const s = await adminDb().collection('hrAudit').where('organizationId', '==', c.orgId).where('employeeId', '==', id).get();
  return { items: s.docs.map(d => { const x = d.data(); return { id: d.id, actorName: x.actorName ?? '', action: x.action, detail: x.detail ?? {}, at: x.at?.toMillis ? new Date(x.at.toMillis()).toISOString() : null }; }).sort((a, b) => (b.at ?? '').localeCompare(a.at ?? '')).slice(0, 100) };
}
