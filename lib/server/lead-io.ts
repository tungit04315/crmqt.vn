// Nhập / xuất Lead số lượng lớn. Nhập theo từng lô (client chia lô và hiển thị tiến độ); mỗi dòng trả kết quả riêng: thành công / trùng / lỗi.
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from './firebase-admin';
import { HttpError } from './errors';
import type { Ctx } from './auth';
import { BATCH, checkRow, normEmail, normPhone, type LeadRow, type RowResult } from '../lead-import-core';
import { crmScope, inDataScope } from '../reports/query';
import { LEAD_STATUS } from '../../types/lead';
import { textCell, toCsv } from '../csv-core';

const WRITE_ROLES = ['super_admin', 'director', 'manager', 'sales'];
const db = () => adminDb();
interface Known { kind: 'Lead' | 'Khách hàng'; code: string; name: string }

export async function loadKnown(orgId: string, excludeLeadId?: string) {
  const [ls, cs] = await Promise.all([db().collection('leads').where('organizationId', '==', orgId).get(), db().collection('customers').where('organizationId', '==', orgId).get()]);
  const phones = new Map<string, Known>(), emails = new Map<string, Known>();
  const add = (kind: Known['kind'], docs: FirebaseFirestore.QueryDocumentSnapshot[]) => { for (const d of docs) { const v = d.data(); if (v.deletedAt || (kind === 'Lead' && d.id === excludeLeadId)) continue; const k: Known = { kind, code: v.code ?? '', name: v.name ?? '' }, p = normPhone(String(v.phone ?? '')), e = normEmail(String(v.email ?? '')); if (p && !phones.has(p)) phones.set(p, k); if (e && !emails.has(e)) emails.set(e, k); } };
  add('Lead', ls.docs); add('Khách hàng', cs.docs);
  return { phones, emails };
}
export async function importBatch(c: Ctx, raw: unknown) {
  if (!WRITE_ROLES.includes(c.role)) throw new HttpError(403, 'forbidden', 'Bạn không có quyền nhập Lead.');
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, importId = typeof b.importId === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(b.importId) ? b.importId : null;
  if (!importId) throw new HttpError(400, 'invalid', 'Thiếu mã lần nhập.');
  if (!Array.isArray(b.rows) || b.rows.length === 0 || b.rows.length > BATCH) throw new HttpError(400, 'invalid', `Mỗi lô gồm 1–${BATCH} dòng.`);
  const skipDup = b.onDuplicate !== 'import', fileName = typeof b.fileName === 'string' ? b.fileName.slice(0, 120) : '', total = Number(b.total) || 0;
  const input = (b.rows as { line?: unknown; data?: unknown }[]).map(r => ({ line: Number(r?.line) || 0, data: (r?.data ?? {}) as LeadRow }));
  const known = await loadKnown(c.orgId), results: RowResult[] = [], toCreate: { line: number; v: ReturnType<typeof okOnly>; owner: Owner }[] = [];
  type Owner = { uid: string; name: string; departmentId: string | null };
  function okOnly(x: ReturnType<typeof checkRow>) { return x.ok ? x.value : null; }
  const me: Owner = { uid: c.uid, name: c.name, departmentId: c.departmentId };
  let users: Map<string, Owner & { dept: string | null }> | null = null;
  const findOwner = async (email: string): Promise<Owner | string> => {
    const e = normEmail(email); if (!e) return me;
    users ??= new Map((await db().collection('users').where('organizationId', '==', c.orgId).get()).docs.filter(u => u.data().status !== 'inactive' && u.data().email).map(u => [normEmail(u.data().email), { uid: u.id, name: (u.data().displayName ?? u.data().email) as string, departmentId: (u.data().departmentId ?? null) as string | null, dept: (u.data().departmentId ?? null) as string | null }] as const));
    const o = users.get(e); if (!o) return `Không tìm thấy người phụ trách "${email}".`;
    if (o.uid === c.uid) return me;
    if (c.role === 'sales') return 'Bạn chỉ được nhập Lead cho chính mình.';
    if (c.role === 'manager' && o.departmentId !== c.departmentId) return 'Trưởng phòng chỉ gán Lead cho nhân viên trong phòng mình.';
    return o;
  };
  const seenP = new Map<string, Known>(), seenE = new Map<string, Known>();
  for (const r of input) {
    const name = String(r.data?.name ?? '').slice(0, 150), chk = checkRow(r.data);
    if (!chk.ok) { results.push({ line: r.line, status: 'error', name, message: chk.error }); continue; }
    const v = chk.value, hitP = v.phoneKey ? (known.phones.get(v.phoneKey) ?? seenP.get(v.phoneKey)) : undefined, hitE = v.emailKey ? (known.emails.get(v.emailKey) ?? seenE.get(v.emailKey)) : undefined, hit = hitP ?? hitE;
    const dupMsg = hit ? `Trùng ${hitP ? `số điện thoại ${v.phoneKey}` : `email ${v.emailKey}`} với ${hit.kind} ${hit.code || '(trong file này)'}${hit.name ? ` – ${hit.name}` : ''}` : '';
    if (hit && skipDup) { results.push({ line: r.line, status: 'duplicate', name: v.name, message: dupMsg }); continue; }
    const o = await findOwner(v.ownerEmail); if (typeof o === 'string') { results.push({ line: r.line, status: 'error', name: v.name, message: o }); continue; }
    toCreate.push({ line: r.line, v: v as never, owner: o });
    const mark: Known = { kind: 'Lead', code: '', name: v.name }; if (v.phoneKey && !seenP.has(v.phoneKey)) seenP.set(v.phoneKey, mark); if (v.emailKey && !seenE.has(v.emailKey)) seenE.set(v.emailKey, mark);
    if (hit) results.push({ line: r.line, status: 'created', name: v.name, message: `Đã nhập dù ${dupMsg.charAt(0).toLowerCase()}${dupMsg.slice(1)}` });
  }
  if (toCreate.length) {
    const counter = db().doc(`counters/${c.orgId}_lead`), refs = toCreate.map(x => db().collection('leads').doc(`${c.uid.slice(0, 10)}_${importId}_${x.line}`));
    const codes = await db().runTransaction(async tx => {
      const [cn, ...ex] = await Promise.all([tx.get(counter), ...refs.map(r => tx.get(r))]); let n = (cn.data()?.value as number | undefined) ?? 0; const out: { code: string; again: boolean }[] = [], now = FieldValue.serverTimestamp();
      toCreate.forEach((x, i) => {
        if (ex[i].exists) { out.push({ code: ex[i].data()?.code ?? '', again: true }); return; } // lô gửi lại do lỗi mạng: không tạo trùng
        n++; const code = `LD${String(n).padStart(5, '0')}`, v = x.v!; out.push({ code, again: false });
        tx.set(refs[i], { name: v.name, contactName: v.contactName, phone: v.phoneKey, email: v.emailKey, website: v.website, industry: v.industry, need: v.need, interest: v.interest, source: v.source || 'Nhập từ file', note: v.note, code, organizationId: c.orgId, status: 'new',
          ownerUid: x.owner.uid, ownerName: x.owner.name, departmentId: x.owner.departmentId, convertedCustomerId: null, createdBy: c.uid, importId, createdAt: now, updatedAt: now, deletedAt: null });
      });
      tx.set(counter, { value: n }); return out;
    });
    toCreate.forEach((x, i) => { const ex = results.find(r => r.line === x.line && r.status === 'created'); if (ex) ex.code = codes[i].code; else results.push({ line: x.line, status: 'created', name: x.v!.name, code: codes[i].code, message: codes[i].again ? 'Đã nhập ở lần gửi trước' : '' }); });
  }
  const n = (s: RowResult['status']) => results.filter(r => r.status === s).length;
  await db().doc(`leadImports/${c.orgId}_${importId}`).set({ organizationId: c.orgId, importId, fileName, total, createdBy: c.uid, createdByName: c.name, created: FieldValue.increment(n('created')), duplicates: FieldValue.increment(n('duplicate')), errors: FieldValue.increment(n('error')), processed: FieldValue.increment(input.length), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  return { results: results.sort((a, b) => a.line - b.line) };
}
/** Xuất Lead trong phạm vi quyền của người dùng (có thể lọc theo trạng thái / từ khóa như trên màn hình). */
export async function exportLeads(c: Ctx, q: { status?: string | null; q?: string | null }) {
  const scope = crmScope('leads', c); if (scope.kind === 'none') throw new HttpError(403, 'forbidden', scope.reason);
  const [snap, us] = await Promise.all([db().collection('leads').where('organizationId', '==', c.orgId).get(), db().collection('users').where('organizationId', '==', c.orgId).get()]);
  const dep = new Map<string, string | null>(us.docs.map(u => [u.id, (u.data().departmentId ?? null) as string | null] as [string, string | null])), term = (q.q ?? '').trim().toLowerCase();
  const rows = snap.docs.map(d => d.data()).filter(v => !v.deletedAt && inDataScope(scope, { ownerUid: v.ownerUid ?? '', departmentId: v.departmentId ?? dep.get(v.ownerUid) ?? null }))
    .filter(v => (!q.status || v.status === q.status) && (!term || [v.name, v.code, v.contactName, v.phone, v.email].some(x => String(x ?? '').toLowerCase().includes(term))))
    .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)).slice(0, 10_000);
  const csv = toCsv([['Mã Lead', 'Tên khách hàng / doanh nghiệp', 'Người liên hệ', 'Số điện thoại', 'Email', 'Website', 'Ngành nghề', 'Nhu cầu', 'Sản phẩm / dịch vụ quan tâm', 'Nguồn', 'Trạng thái', 'Người phụ trách', 'Ngày tạo', 'Ghi chú'],
    ...rows.map(v => [v.code ?? '', v.name ?? '', v.contactName ?? '', v.phone ? textCell(normPhone(String(v.phone)) || String(v.phone)) : '', v.email ?? '', v.website ?? '', v.industry ?? '', v.need ?? '', v.interest ?? '', v.source ?? '', LEAD_STATUS[v.status as keyof typeof LEAD_STATUS] ?? v.status ?? '', v.ownerName ?? '', v.createdAt?.toDate ? new Date(v.createdAt.toMillis() + 7 * 3600_000).toISOString().slice(0, 10) : '', v.note ?? ''])]);
  return new Response(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Disposition': `attachment; filename="lead-${new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10)}.csv"` } });
}
