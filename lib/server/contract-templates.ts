// Mẫu hợp đồng tùy chỉnh: lưu `contractTemplates/{id}`. Chỉ Giám đốc / Quản trị viên được tạo, sửa, lưu trữ mẫu; nhân viên có quyền tạo hợp đồng chỉ đọc các mẫu đang dùng.
// Mỗi lần sửa tăng `version`; hợp đồng đã tạo giữ bản chụp mẫu nên không bị ảnh hưởng.
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { randomBytes } from 'node:crypto';
import { adminDb } from './firebase-admin';
import { HttpError } from './errors';
import type { Ctx } from './auth';
import { actorOf } from './opportunities';
import { ccan } from '../contract-core';
import { parseTemplate, sampleDoc, templateChanges, type ContractTemplate, type StoredTemplate } from '../contract-template/core';
import { renderContractPdf } from './contract-pdf';

export interface TemplateHistory { id: string; version: number; action: 'create' | 'update' | 'archive' | 'unarchive' | 'restore'; changes: string[]; byName: string; at: string }
/** Mỗi lần tạo/sửa/ngừng dùng/khôi phục ghi một dòng nhật ký kèm bản chụp mẫu (để xem lại và khôi phục). */
const hist = (c: Ctx, version: number, action: TemplateHistory['action'], template: ContractTemplate, changes: string[]) =>
  ({ organizationId: c.orgId, version, action, changes: changes.slice(0, 30), template, byUid: c.uid, byName: c.name, at: FieldValue.serverTimestamp() });
const col = () => adminDb().collection('contractTemplates');
export const TEMPLATE_ROLES = ['super_admin', 'director'];
const manage = (c: Ctx) => { if (!TEMPLATE_ROLES.includes(c.role)) throw new HttpError(403, 'forbidden', 'Chỉ Giám đốc hoặc Quản trị viên mới được quản lý mẫu hợp đồng.'); };
const see = (c: Ctx) => { if (!ccan.create(actorOf(c)) && !TEMPLATE_ROLES.includes(c.role)) throw new HttpError(403, 'forbidden', 'Bạn không có quyền xem mẫu hợp đồng.'); };
const tsIso = (v: unknown) => (v instanceof Timestamp ? v.toDate().toISOString() : typeof (v as { toDate?: () => Date } | null)?.toDate === 'function' ? (v as { toDate: () => Date }).toDate().toISOString() : '');

function dto(id: string, d: FirebaseFirestore.DocumentData): StoredTemplate {
  const t = d.template as ContractTemplate;
  return { ...t, id, version: d.version ?? 1, status: d.status === 'archived' ? 'archived' : 'active', updatedAt: tsIso(d.updatedAt), updatedByName: d.updatedByName ?? '' };
}
async function loadRaw(c: Ctx, id: string) {
  const d = (await col().doc(id).get()).data();
  if (!d || d.organizationId !== c.orgId) throw new HttpError(404, 'not-found', 'Không tìm thấy mẫu hợp đồng.');
  return d;
}
export async function listTemplates(c: Ctx) {
  see(c); const snap = await col().where('organizationId', '==', c.orgId).limit(200).get(), can = TEMPLATE_ROLES.includes(c.role);
  const items = snap.docs.map(x => dto(x.id, x.data())).filter(x => can || x.status === 'active').sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  return { items, can: { manage: can } };
}
export async function getTemplate(c: Ctx, id: string) {
  see(c); const d = await loadRaw(c, id), t = dto(id, d);
  if (t.status === 'archived' && !TEMPLATE_ROLES.includes(c.role)) throw new HttpError(404, 'not-found', 'Không tìm thấy mẫu hợp đồng.');
  return { template: t, can: { manage: TEMPLATE_ROLES.includes(c.role) } };
}
/** Mẫu ĐANG DÙNG để tạo hợp đồng mới (đã kiểm tra tổ chức và trạng thái). */
export async function activeTemplate(c: Ctx, id: string): Promise<{ tpl: ContractTemplate; ref: { id: string; version: number } }> {
  if (!id) throw new HttpError(400, 'invalid', 'Vui lòng chọn mẫu hợp đồng.');
  const d = await loadRaw(c, id);
  if (d.status === 'archived') throw new HttpError(409, 'archived', 'Mẫu hợp đồng này đã ngừng sử dụng.');
  return { tpl: d.template as ContractTemplate, ref: { id, version: d.version ?? 1 } };
}
export async function saveTemplate(c: Ctx, id: string | null, raw: unknown) {
  manage(c); const p = parseTemplate((raw as { template?: unknown } | null)?.template ?? raw); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  const t = p.value, db = adminDb();
  const dup = await col().where('organizationId', '==', c.orgId).where('code', '==', t.code).limit(2).get();
  if (dup.docs.some(x => x.id !== id)) throw new HttpError(409, 'duplicate-code', `Mã loại “${t.code}” đã được dùng cho mẫu khác.`);
  if (id) {
    const ref = col().doc(id), version = (raw as { version?: unknown })?.version;
    return db.runTransaction(async tx => {
      const cur = (await tx.get(ref)).data();
      if (!cur || cur.organizationId !== c.orgId) throw new HttpError(404, 'not-found', 'Không tìm thấy mẫu hợp đồng.');
      if (typeof version === 'number' && cur.version !== version) throw new HttpError(409, 'conflict', 'Mẫu vừa được người khác cập nhật. Vui lòng tải lại trang.');
      const next = (cur.version ?? 1) + 1;
      tx.set(ref.collection('history').doc(`v${next}`), hist(c, next, 'update', t, templateChanges(cur.template as ContractTemplate, t)));
      tx.update(ref, { template: t, code: t.code, name: t.name, version: next, updatedBy: c.uid, updatedByName: c.name, updatedAt: FieldValue.serverTimestamp() });
      return { id, created: false, version: next };
    });
  }
  const nid = `tpl_${randomBytes(8).toString('hex')}`;
  const batch = db.runTransaction(async tx => {
    tx.set(col().doc(nid), { organizationId: c.orgId, template: t, code: t.code, name: t.name, status: 'active', version: 1, createdBy: c.uid, updatedBy: c.uid, updatedByName: c.name, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
    tx.set(col().doc(nid).collection('history').doc('v1'), hist(c, 1, 'create', t, ['Tạo mẫu mới']));
  });
  await batch;
  return { id: nid, created: true };
}
export async function setTemplateStatus(c: Ctx, id: string, status: unknown) {
  manage(c); if (status !== 'active' && status !== 'archived') throw new HttpError(400, 'invalid', 'Trạng thái không hợp lệ.');
  const cur = await loadRaw(c, id); if ((cur.status === 'archived' ? 'archived' : 'active') === status) return { id, status };
  await col().doc(id).update({ status, updatedBy: c.uid, updatedByName: c.name, updatedAt: FieldValue.serverTimestamp() });
  await col().doc(id).collection('history').doc().set(hist(c, cur.version ?? 1, status === 'archived' ? 'archive' : 'unarchive', cur.template as ContractTemplate, [status === 'archived' ? 'Ngừng sử dụng mẫu' : 'Bật lại mẫu']));
  return { id, status };
}
/** PDF xem thử từ mẫu đang soạn (chưa cần lưu) với dữ liệu minh họa. */
export async function previewTemplatePdf(c: Ctx, raw: unknown) {
  manage(c); const p = parseTemplate((raw as { template?: unknown } | null)?.template ?? raw); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  const { bytes } = await renderContractPdf(sampleDoc(p.value)); return { bytes, fileName: 'xem-thu-mau-hop-dong.pdf' };
}

/** Nhật ký thay đổi của một mẫu (mới nhất trước). */
export async function listTemplateHistory(c: Ctx, id: string): Promise<{ items: TemplateHistory[] }> {
  manage(c); await loadRaw(c, id);
  const snap = await col().doc(id).collection('history').limit(200).get();
  const items = snap.docs.map(x => { const d = x.data(); return { id: x.id, version: d.version ?? 0, action: d.action, changes: Array.isArray(d.changes) ? d.changes : [], byName: d.byName ?? '', at: tsIso(d.at) } as TemplateHistory; })
    .sort((a, b) => (b.at || '').localeCompare(a.at || '') || b.version - a.version);
  return { items };
}
/** Khôi phục nội dung của một phiên bản cũ: tạo phiên bản MỚI có nội dung bằng bản cũ (không xóa lịch sử). */
export async function restoreTemplateVersion(c: Ctx, id: string, versionIn: unknown) {
  manage(c); const v = Number(versionIn); if (!Number.isInteger(v) || v < 1) throw new HttpError(400, 'invalid', 'Phiên bản không hợp lệ.');
  const ref = col().doc(id);
  return adminDb().runTransaction(async tx => {
    const cur = (await tx.get(ref)).data(), old = (await tx.get(ref.collection('history').doc(`v${v}`))).data();
    if (!cur || cur.organizationId !== c.orgId) throw new HttpError(404, 'not-found', 'Không tìm thấy mẫu hợp đồng.');
    if (!old?.template) throw new HttpError(404, 'not-found', 'Không tìm thấy phiên bản này.');
    const t = old.template as ContractTemplate, dup = cur.code !== t.code ? await col().where('organizationId', '==', c.orgId).where('code', '==', t.code).limit(2).get() : null;
    if (dup?.docs.some(x => x.id !== id)) throw new HttpError(409, 'duplicate-code', `Mã loại “${t.code}” của phiên bản này đã được mẫu khác dùng.`);
    const next = (cur.version ?? 1) + 1;
    tx.set(ref.collection('history').doc(`v${next}`), hist(c, next, 'restore', t, [`Khôi phục nội dung phiên bản ${v}`]));
    tx.update(ref, { template: t, code: t.code, name: t.name, version: next, updatedBy: c.uid, updatedByName: c.name, updatedAt: FieldValue.serverTimestamp() });
    return { id, version: next };
  });
}
