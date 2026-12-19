// Tài liệu đào tạo: danh mục + tài liệu. Mọi thao tác qua API (Admin SDK); trình duyệt không đọc/ghi trực tiếp.
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from './firebase-admin';
import { HttpError } from './errors';
import type { Ctx } from './auth';
import { iso } from './opportunities';
import { DEFAULT_CATEGORIES, foldVi, parseCategoryName, parseDocInput, searchTextOf, tcan, type CategoryDto, type DocDetailDto, type DocListDto, type DocStatus } from '../training-core';

const DOCS = 'trainingDocs', CATS = 'trainingCategories', MAX_LIST = 1000;
const forbid = (m: string) => new HttpError(403, 'forbidden', m);
const notFound = () => new HttpError(404, 'not-found', 'Không tìm thấy tài liệu hoặc bạn không có quyền xem.');
const slug = (s: string) => foldVi(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'dm';
const actor = (c: Ctx) => ({ uid: c.uid, role: c.role });

interface CatRow { id: string; name: string; order: number }
interface DocRow { id: string; organizationId: string; title: string; summary: string; categoryId: string; tags: string[]; status: DocStatus; locked: boolean; html: string; searchText: string; authorUid: string; authorName: string; updatedByName: string; updatedAt: unknown; createdAt: unknown; version: number; deletedAt?: unknown }

/** Lần đầu: tạo 5 danh mục mặc định (mã cố định theo tên nên chạy song song cũng không nhân đôi). */
async function categoriesOf(orgId: string): Promise<CatRow[]> {
  const db = adminDb(), q = db.collection(CATS).where('organizationId', '==', orgId);
  let snap = await q.get();
  if (snap.empty) {
    for (const [i, name] of DEFAULT_CATEGORIES.entries()) await db.doc(`${CATS}/${orgId}_${slug(name)}`).set({ organizationId: orgId, name, order: i + 1, createdBy: 'system', createdAt: FieldValue.serverTimestamp() });
    snap = await q.get();
  }
  return snap.docs.map(d => ({ id: d.id, name: String(d.data().name ?? ''), order: Number(d.data().order ?? 0) })).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'vi'));
}
export async function listTrainingCategories(c: Ctx) {
  const cats = await categoriesOf(c.orgId); return { categories: cats.map(x => ({ ...x, count: 0 })) as CategoryDto[], can: { manageCategory: tcan.manageCategory(actor(c)), lock: tcan.lock(actor(c)) } };
}
async function allDocs(orgId: string): Promise<DocRow[]> {
  const snap = await adminDb().collection(DOCS).where('organizationId', '==', orgId).limit(MAX_LIST).get();
  return snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<DocRow, 'id'>) })).filter(d => !d.deletedAt);
}
const toList = (c: Ctx, d: DocRow, cats: Map<string, string>): DocListDto => ({
  id: d.id, title: d.title, summary: d.summary, categoryId: d.categoryId, categoryName: cats.get(d.categoryId) ?? 'Chưa phân loại', tags: d.tags ?? [], status: d.status, locked: !!d.locked,
  authorUid: d.authorUid, authorName: d.authorName, updatedAt: iso(d.updatedAt), updatedByName: d.updatedByName ?? d.authorName, can: { edit: tcan.edit(actor(c), d), remove: tcan.remove(actor(c), d) },
});

export interface ListQuery { cat?: string; q?: string; tag?: string; mine?: boolean }
export async function listTraining(c: Ctx, f: ListQuery = {}) {
  const [cats, docs] = await Promise.all([categoriesOf(c.orgId), allDocs(c.orgId)]);
  const names = new Map(cats.map(x => [x.id, x.name])), visible = docs.filter(d => tcan.view(actor(c), d));
  const counts = new Map<string, number>(); for (const d of visible) counts.set(d.categoryId, (counts.get(d.categoryId) ?? 0) + 1);
  const q = foldVi((f.q ?? '').trim()), tag = (f.tag ?? '').trim().toLowerCase();
  const items = visible.filter(d => (!f.cat || d.categoryId === f.cat) && (!f.mine || d.authorUid === c.uid) && (!tag || (d.tags ?? []).some(t => t.toLowerCase() === tag)) && (!q || d.searchText.includes(q)))
    .map(d => toList(c, d, names)).sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
  const allTags = [...new Set(visible.flatMap(d => d.tags ?? []))].sort((a, b) => a.localeCompare(b, 'vi')).slice(0, 60);
  const categories: CategoryDto[] = cats.map(x => ({ ...x, count: counts.get(x.id) ?? 0 }));
  return { items, categories, tags: allTags, total: visible.length, can: { manageCategory: tcan.manageCategory(actor(c)), lock: tcan.lock(actor(c)) } };
}

async function loadDoc(c: Ctx, id: string): Promise<DocRow> {
  const d = (await adminDb().doc(`${DOCS}/${id}`).get()).data() as Omit<DocRow, 'id'> | undefined;
  if (!d || d.organizationId !== c.orgId || d.deletedAt || !tcan.view(actor(c), d)) throw notFound();
  return { id, ...d };
}
export async function getTrainingDoc(c: Ctx, id: string): Promise<DocDetailDto> {
  const [d, cats] = await Promise.all([loadDoc(c, id), categoriesOf(c.orgId)]);
  return { ...toList(c, d, new Map(cats.map(x => [x.id, x.name]))), html: d.html, version: d.version ?? 1, createdAt: iso(d.createdAt) };
}
async function checkCategory(orgId: string, id: string) { if (!(await categoriesOf(orgId)).some(x => x.id === id)) throw new HttpError(400, 'invalid', 'Danh mục không tồn tại.'); }

export async function createTrainingDoc(c: Ctx, raw: unknown) {
  const p = parseDocInput(raw); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  await checkCategory(c.orgId, p.value.categoryId);
  const rid = raw && typeof raw === 'object' && typeof (raw as { requestId?: unknown }).requestId === 'string' ? (raw as { requestId: string }).requestId : '';
  if (!/^[\w-]{16,64}$/.test(rid)) throw new HttpError(400, 'invalid', 'Thiếu mã yêu cầu.');
  const ref = adminDb().doc(`${DOCS}/${c.uid.slice(0, 10)}_${rid}`); if ((await ref.get()).exists) return { id: ref.id, duplicate: true };
  const v = p.value;
  await ref.set({ organizationId: c.orgId, title: v.title, summary: v.summary, categoryId: v.categoryId, tags: v.tags, status: v.status, locked: tcan.lock(actor(c)) ? v.locked : false, html: v.html, searchText: searchTextOf(v),
    authorUid: c.uid, authorName: c.name, updatedBy: c.uid, updatedByName: c.name, version: 1, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), deletedAt: null });
  return { id: ref.id };
}
export async function updateTrainingDoc(c: Ctx, id: string, raw: unknown) {
  const version = raw && typeof raw === 'object' ? (raw as { version?: unknown }).version : undefined; if (typeof version !== 'number') throw new HttpError(400, 'invalid', 'Thiếu số phiên bản.');
  const p = parseDocInput(raw); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  await checkCategory(c.orgId, p.value.categoryId);
  const db = adminDb(), ref = db.doc(`${DOCS}/${id}`), v = p.value;
  await db.runTransaction(async tx => {
    const cur = (await tx.get(ref)).data() as DocRow | undefined;
    if (!cur || cur.organizationId !== c.orgId || cur.deletedAt || !tcan.view(actor(c), cur)) throw notFound();
    if (!tcan.edit(actor(c), cur)) throw forbid('Tài liệu này đã bị khóa — chỉ Quản trị viên hoặc Giám đốc được chỉnh sửa.');
    if ((cur.version ?? 1) !== version) throw new HttpError(409, 'conflict', 'Tài liệu vừa được người khác cập nhật. Hãy tải lại trang để xem bản mới nhất.');
    tx.update(ref, { title: v.title, summary: v.summary, categoryId: v.categoryId, tags: v.tags, status: v.status, locked: tcan.lock(actor(c)) ? v.locked : !!cur.locked, html: v.html, searchText: searchTextOf(v),
      updatedBy: c.uid, updatedByName: c.name, updatedAt: FieldValue.serverTimestamp(), version: FieldValue.increment(1) });
  });
  return { id };
}
export async function deleteTrainingDoc(c: Ctx, id: string) {
  const d = await loadDoc(c, id); if (!tcan.remove(actor(c), d)) throw forbid(d.locked ? 'Tài liệu đã khóa — chỉ Quản trị viên hoặc Giám đốc được xóa.' : 'Chỉ người soạn hoặc Quản trị viên/Giám đốc được xóa tài liệu.');
  await adminDb().doc(`${DOCS}/${id}`).update({ deletedAt: FieldValue.serverTimestamp(), updatedBy: c.uid, updatedByName: c.name, updatedAt: FieldValue.serverTimestamp() });
  return { ok: true };
}

// ---- Danh mục ----
const dupName = async (orgId: string, name: string, except?: string) => (await categoriesOf(orgId)).some(x => x.id !== except && foldVi(x.name) === foldVi(name));
export async function createTrainingCategory(c: Ctx, raw: unknown) {
  const p = parseCategoryName(raw); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  const cats = await categoriesOf(c.orgId); if (cats.length >= 50) throw new HttpError(400, 'invalid', 'Tối đa 50 danh mục.');
  if (await dupName(c.orgId, p.value)) throw new HttpError(409, 'exists', 'Đã có danh mục trùng tên.');
  const ref = adminDb().collection(CATS).doc();
  await ref.set({ organizationId: c.orgId, name: p.value, order: Math.max(0, ...cats.map(x => x.order)) + 1, createdBy: c.uid, createdAt: FieldValue.serverTimestamp() });
  return { id: ref.id };
}
async function loadCat(c: Ctx, id: string) {
  const d = (await adminDb().doc(`${CATS}/${id}`).get()).data(); if (!d || d.organizationId !== c.orgId) throw new HttpError(404, 'not-found', 'Không tìm thấy danh mục.');
}
export async function renameTrainingCategory(c: Ctx, id: string, raw: unknown) {
  if (!tcan.manageCategory(actor(c))) throw forbid('Chỉ Quản trị viên hoặc Giám đốc được đổi tên danh mục.');
  const p = parseCategoryName(raw); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  await loadCat(c, id); if (await dupName(c.orgId, p.value, id)) throw new HttpError(409, 'exists', 'Đã có danh mục trùng tên.');
  await adminDb().doc(`${CATS}/${id}`).update({ name: p.value }); return { ok: true };
}
export async function deleteTrainingCategory(c: Ctx, id: string) {
  if (!tcan.manageCategory(actor(c))) throw forbid('Chỉ Quản trị viên hoặc Giám đốc được xóa danh mục.');
  await loadCat(c, id);
  if ((await allDocs(c.orgId)).some(d => d.categoryId === id)) throw new HttpError(409, 'in-use', 'Danh mục còn tài liệu — hãy chuyển tài liệu sang danh mục khác trước.');
  await adminDb().doc(`${CATS}/${id}`).delete(); return { ok: true };
}
