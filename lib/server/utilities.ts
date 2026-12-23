// Tiện ích: link công cụ dùng chung theo tổ chức. Mọi thao tác qua API (Admin SDK); trình duyệt không đọc/ghi trực tiếp.
import { createHash } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from './firebase-admin';
import { HttpError } from './errors';
import type { Ctx } from './auth';
import { iso } from './opportunities';
import {
  CAT_COLORS, DEFAULT_UTIL_CATEGORIES, MAX_CATEGORIES, MAX_UTILITIES, foldVi, parseBulk, parseCategoryInput, parseUtilityInput, ucan,
  UTIL_STATUS, type CatColor, type CategoryDto, type UtilStatus, type UtilityDto,
} from '../utilities-core';

const ITEMS = 'utilities', CATS = 'utilityCategories';
const bad = (m: string) => new HttpError(400, 'invalid', m);
const needManage = (c: Ctx, what: string) => { if (!ucan.manage(c.role)) throw new HttpError(403, 'forbidden', `Chỉ Quản trị viên hoặc Giám đốc được ${what}.`); };
const slug = (s: string) => foldVi(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'dm';

interface CatRow { id: string; name: string; color: CatColor; order: number }
interface ItemRow { id: string; organizationId: string; name: string; url: string; description: string; categoryId: string; status: UtilStatus; updatedAt?: unknown }

/** Lần đầu: tạo danh mục mặc định (mã cố định theo tên nên chạy song song cũng không nhân đôi). */
async function categoriesOf(orgId: string): Promise<CatRow[]> {
  const db = adminDb(), q = db.collection(CATS).where('organizationId', '==', orgId);
  let snap = await q.get();
  if (snap.empty) {
    for (const [i, x] of DEFAULT_UTIL_CATEGORIES.entries()) await db.doc(`${CATS}/${orgId}_${slug(x.name)}`).set({ organizationId: orgId, name: x.name, color: x.color, order: i + 1, createdBy: 'system', createdAt: FieldValue.serverTimestamp() });
    snap = await q.get();
  }
  return snap.docs.map(d => { const v = d.data(); return { id: d.id, name: String(v.name ?? ''), color: (CAT_COLORS.includes(v.color) ? v.color : 'slate') as CatColor, order: Number(v.order ?? 0) }; })
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'vi'));
}
async function allItems(orgId: string): Promise<ItemRow[]> {
  const snap = await adminDb().collection(ITEMS).where('organizationId', '==', orgId).limit(MAX_UTILITIES + 50).get();
  return snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<ItemRow, 'id'>) }));
}

/** Người thường: chỉ thấy tiện ích đang hoạt động / tạm dừng. Người quản lý: thấy cả tiện ích đã ẩn. */
export async function listUtilities(c: Ctx) {
  const manage = ucan.manage(c.role), [cats, rows] = await Promise.all([categoriesOf(c.orgId), allItems(c.orgId)]);
  const byId = new Map(cats.map(x => [x.id, x])), visible = rows.filter(r => manage || r.status !== 'hidden');
  const items: UtilityDto[] = visible.map(r => { const k = byId.get(r.categoryId); return { id: r.id, name: r.name, url: r.url, description: r.description ?? '', categoryId: r.categoryId, categoryName: k?.name ?? 'Chưa phân loại', categoryColor: k?.color ?? 'slate', status: r.status, updatedAt: iso(r.updatedAt) }; })
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  const counts = new Map<string, number>(); for (const i of items) counts.set(i.categoryId, (counts.get(i.categoryId) ?? 0) + 1);
  const categories: CategoryDto[] = cats.map(x => ({ ...x, count: counts.get(x.id) ?? 0 }));
  return { items, categories, can: { manage } };
}

async function loadCat(c: Ctx, id: string) {
  const d = (await adminDb().doc(`${CATS}/${id}`).get()).data(); if (!d || d.organizationId !== c.orgId) throw new HttpError(404, 'not-found', 'Không tìm thấy danh mục.'); return d;
}
async function loadItem(c: Ctx, id: string) {
  const d = (await adminDb().doc(`${ITEMS}/${id}`).get()).data(); if (!d || d.organizationId !== c.orgId) throw new HttpError(404, 'not-found', 'Không tìm thấy tiện ích.'); return d;
}

export async function createUtility(c: Ctx, raw: unknown) {
  needManage(c, 'thêm tiện ích');
  const p = parseUtilityInput(raw); if (!p.ok) throw bad(p.error);
  const requestId = (raw as { requestId?: unknown })?.requestId; if (typeof requestId !== 'string' || requestId.length < 16 || requestId.length > 100) throw bad('Thiếu mã chống gửi trùng.');
  await loadCat(c, p.value.categoryId);
  if ((await allItems(c.orgId)).length >= MAX_UTILITIES) throw bad(`Tối đa ${MAX_UTILITIES} tiện ích.`);
  const id = createHash('sha256').update(`${c.uid}:${requestId}`).digest('hex').slice(0, 32), ref = adminDb().doc(`${ITEMS}/${id}`);
  await adminDb().runTransaction(async t => {
    if ((await t.get(ref)).exists) return; // gửi lại cùng một lần → không tạo thêm
    t.set(ref, { organizationId: c.orgId, ...p.value, createdBy: c.uid, createdAt: FieldValue.serverTimestamp(), updatedBy: c.uid, updatedAt: FieldValue.serverTimestamp() });
  });
  return { id };
}

/** PATCH: chỉ có {status} → đổi trạng thái nhanh (công tắc); đủ trường → sửa toàn bộ. */
export async function updateUtility(c: Ctx, id: string, raw: unknown) {
  needManage(c, 'sửa tiện ích');
  const old = await loadItem(c, id), b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  let patch: Record<string, unknown>;
  if (Object.keys(b).length === 1 && 'status' in b) { if (!UTIL_STATUS.includes(b.status as UtilStatus)) throw bad('Trạng thái không hợp lệ.'); patch = { status: b.status }; }
  else { const p = parseUtilityInput(b); if (!p.ok) throw bad(p.error); if (p.value.categoryId !== old.categoryId) await loadCat(c, p.value.categoryId); patch = { ...p.value }; }
  await adminDb().doc(`${ITEMS}/${id}`).update({ ...patch, updatedBy: c.uid, updatedAt: FieldValue.serverTimestamp() });
  return { ok: true };
}
export async function deleteUtility(c: Ctx, id: string) {
  needManage(c, 'xóa tiện ích'); await loadItem(c, id); await adminDb().doc(`${ITEMS}/${id}`).delete(); return { ok: true };
}
/** Đổi trạng thái hoặc xóa nhiều tiện ích một lần; bỏ qua mã không thuộc tổ chức. */
export async function bulkUtilities(c: Ctx, raw: unknown) {
  needManage(c, 'thao tác hàng loạt');
  const p = parseBulk(raw); if (!p.ok) throw bad(p.error);
  let done = 0;
  for (const id of p.value.ids) {
    const d = (await adminDb().doc(`${ITEMS}/${id}`).get()).data(); if (!d || d.organizationId !== c.orgId) continue;
    if (p.value.action === 'delete') await adminDb().doc(`${ITEMS}/${id}`).delete();
    else await adminDb().doc(`${ITEMS}/${id}`).update({ status: p.value.action, updatedBy: c.uid, updatedAt: FieldValue.serverTimestamp() });
    done++;
  }
  return { done };
}

const dupName = async (orgId: string, name: string, except?: string) => (await categoriesOf(orgId)).some(x => x.id !== except && foldVi(x.name) === foldVi(name));
export async function createUtilityCategory(c: Ctx, raw: unknown) {
  needManage(c, 'thêm danh mục');
  const p = parseCategoryInput(raw); if (!p.ok) throw bad(p.error);
  const cats = await categoriesOf(c.orgId); if (cats.length >= MAX_CATEGORIES) throw bad(`Tối đa ${MAX_CATEGORIES} danh mục.`);
  if (await dupName(c.orgId, p.value.name)) throw new HttpError(409, 'exists', 'Đã có danh mục trùng tên.');
  const ref = adminDb().collection(CATS).doc();
  await ref.set({ organizationId: c.orgId, name: p.value.name, color: p.value.color ?? CAT_COLORS[cats.length % CAT_COLORS.length], order: Math.max(0, ...cats.map(x => x.order)) + 1, createdBy: c.uid, createdAt: FieldValue.serverTimestamp() });
  return { id: ref.id };
}
export async function updateUtilityCategory(c: Ctx, id: string, raw: unknown) {
  needManage(c, 'sửa danh mục');
  const p = parseCategoryInput(raw, false); if (!p.ok) throw bad(p.error);
  await loadCat(c, id); const patch: Record<string, unknown> = {};
  if (p.value.name) { if (await dupName(c.orgId, p.value.name, id)) throw new HttpError(409, 'exists', 'Đã có danh mục trùng tên.'); patch.name = p.value.name; }
  if (p.value.color) patch.color = p.value.color;
  if (!Object.keys(patch).length) throw bad('Không có thay đổi nào.');
  await adminDb().doc(`${CATS}/${id}`).update(patch); return { ok: true };
}
export async function deleteUtilityCategory(c: Ctx, id: string) {
  needManage(c, 'xóa danh mục'); await loadCat(c, id);
  if ((await allItems(c.orgId)).some(r => r.categoryId === id)) throw new HttpError(409, 'in-use', 'Danh mục còn tiện ích — hãy chuyển tiện ích sang danh mục khác trước.');
  await adminDb().doc(`${CATS}/${id}`).delete(); return { ok: true };
}
