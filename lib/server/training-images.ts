// Thư viện ảnh Tài liệu đào tạo lưu trong Firestore (không cần Firebase Storage).
// trainingImages: thông tin + ảnh thu nhỏ (nhẹ, dùng cho danh sách) · trainingImageData: nội dung ảnh gốc (đọc khi hiển thị) · trainingImageFolders: thư mục.
import { createHash, randomBytes } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from './firebase-admin';
import { HttpError } from './errors';
import type { Ctx } from './auth';
import { iso } from './opportunities';
import { MAX_FOLDER_DEPTH, NO_FOLDER, IMG_ID_RE, decodeImage, foldName, icn, imageUrl, parseName, parseUpload, type FolderDto, type ImageDto, type LibraryDto } from '../training-images-core';

const IMGS = 'trainingImages', DATA = 'trainingImageData', FOLDERS = 'trainingImageFolders', DOCS = 'trainingDocs', PAGE = 150;
const actor = (c: Ctx) => ({ uid: c.uid, role: c.role });
const nf = (m: string) => new HttpError(404, 'not-found', m);
interface FolderRow { id: string; organizationId: string; name: string; nameFold: string; parentId: string | null; createdBy: string; count?: number }
interface ImgRow { id: string; organizationId: string; folderId: string | null; name: string; nameFold: string; mime: string; bytes: number; width: number; height: number; thumb: string; authorUid: string; authorName: string; createdAt?: unknown }

const folderDto = (c: Ctx, f: FolderRow): FolderDto => ({ id: f.id, name: f.name, parentId: f.parentId ?? null, count: Math.max(0, f.count ?? 0), can: { rename: icn.manage(actor(c), f.createdBy), remove: icn.manage(actor(c), f.createdBy) } });
const imageDto = (c: Ctx, i: ImgRow): ImageDto => ({ id: i.id, src: imageUrl(i.id), name: i.name, folderId: i.folderId ?? null, bytes: i.bytes, width: i.width, height: i.height, thumb: i.thumb, authorName: i.authorName, createdAt: iso(i.createdAt), can: { rename: icn.manage(actor(c), i.authorUid), remove: icn.manage(actor(c), i.authorUid) } });
async function foldersOf(orgId: string): Promise<FolderRow[]> {
  const s = await adminDb().collection(FOLDERS).where('organizationId', '==', orgId).limit(400).get();
  return s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<FolderRow, 'id'>) }));
}
async function loadFolder(c: Ctx, id: string): Promise<FolderRow> {
  const d = (await adminDb().doc(`${FOLDERS}/${id}`).get()).data() as Omit<FolderRow, 'id'> | undefined;
  if (!d || d.organizationId !== c.orgId) throw nf('Không tìm thấy thư mục.'); return { id, ...d };
}
async function loadImage(c: Ctx, id: string): Promise<ImgRow> {
  const d = IMG_ID_RE.test(id) ? ((await adminDb().doc(`${IMGS}/${id}`).get()).data() as Omit<ImgRow, 'id'> | undefined) : undefined;
  if (!d || d.organizationId !== c.orgId) throw nf('Không tìm thấy ảnh.'); return { id, ...d };
}
const bump = (id: string | null | undefined, n: number) => (id ? adminDb().doc(`${FOLDERS}/${id}`).update({ count: FieldValue.increment(n) }) : Promise.resolve());

export async function listImageLibrary(c: Ctx, f: { folder?: string; q?: string } = {}): Promise<LibraryDto> {
  const folders = await foldersOf(c.orgId), q = foldName((f.q ?? '').trim());
  let rows: ImgRow[];
  if (q) {
    const s = await adminDb().collection(IMGS).where('organizationId', '==', c.orgId).limit(1500).get();
    rows = s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<ImgRow, 'id'>) })).filter(r => r.nameFold.includes(q));
  } else {
    const fid = !f.folder || f.folder === NO_FOLDER ? null : f.folder; if (fid && !folders.some(x => x.id === fid)) throw nf('Không tìm thấy thư mục.');
    const s = await adminDb().collection(IMGS).where('organizationId', '==', c.orgId).where('folderId', '==', fid).limit(1000).get();
    rows = s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<ImgRow, 'id'>) }));
  }
  rows.sort((a, b) => (iso(b.createdAt) ?? '').localeCompare(iso(a.createdAt) ?? ''));
  return { folders: folders.map(x => folderDto(c, x)).sort((a, b) => a.name.localeCompare(b.name, 'vi')), images: rows.slice(0, PAGE).map(r => imageDto(c, r)), more: rows.length > PAGE };
}

async function depthOf(c: Ctx, parentId: string | null): Promise<number> {
  let d = 0, cur = parentId; while (cur) { const p = await loadFolder(c, cur); d++; cur = p.parentId ?? null; if (d > 10) break; } return d;
}
async function dupFolder(orgId: string, parentId: string | null, fold: string, exceptId?: string) {
  if ((await foldersOf(orgId)).some(x => (x.parentId ?? null) === parentId && x.nameFold === fold && x.id !== exceptId)) throw new HttpError(409, 'exists', 'Đã có thư mục cùng tên ở vị trí này.');
}
export async function createImageFolder(c: Ctx, raw: unknown) {
  const o = (raw && typeof raw === 'object' ? raw : {}) as { name?: unknown; parentId?: unknown }, nm = parseName(o.name, 'Tên thư mục'); if (!nm.ok) throw new HttpError(400, 'invalid', nm.error);
  const parentId = typeof o.parentId === 'string' && o.parentId && o.parentId !== NO_FOLDER ? o.parentId : null;
  if (parentId) await loadFolder(c, parentId);
  if ((await depthOf(c, parentId)) >= MAX_FOLDER_DEPTH) throw new HttpError(400, 'invalid', `Thư mục chỉ lồng tối đa ${MAX_FOLDER_DEPTH} cấp.`);
  const fold = foldName(nm.value); await dupFolder(c.orgId, parentId, fold);
  const id = `f${randomBytes(10).toString('hex')}`;
  await adminDb().doc(`${FOLDERS}/${id}`).set({ organizationId: c.orgId, name: nm.value, nameFold: fold, parentId, count: 0, createdBy: c.uid, createdAt: FieldValue.serverTimestamp() });
  return { id };
}
export async function renameImageFolder(c: Ctx, id: string, raw: unknown) {
  const f = await loadFolder(c, id); if (!icn.manage(actor(c), f.createdBy)) throw new HttpError(403, 'forbidden', 'Bạn không có quyền đổi tên thư mục này.');
  const nm = parseName((raw as { name?: unknown } | null)?.name, 'Tên thư mục'); if (!nm.ok) throw new HttpError(400, 'invalid', nm.error);
  const fold = foldName(nm.value); await dupFolder(c.orgId, f.parentId ?? null, fold, id);
  await adminDb().doc(`${FOLDERS}/${id}`).update({ name: nm.value, nameFold: fold }); return { ok: true };
}
export async function deleteImageFolder(c: Ctx, id: string) {
  const f = await loadFolder(c, id); if (!icn.manage(actor(c), f.createdBy)) throw new HttpError(403, 'forbidden', 'Bạn không có quyền xóa thư mục này.');
  if ((await foldersOf(c.orgId)).some(x => x.parentId === id)) throw new HttpError(409, 'in-use', 'Thư mục còn thư mục con. Hãy xóa hoặc chuyển chúng đi trước.');
  const used = await adminDb().collection(IMGS).where('organizationId', '==', c.orgId).where('folderId', '==', id).limit(1).get();
  if (!used.empty) throw new HttpError(409, 'in-use', 'Thư mục còn ảnh. Hãy chuyển hoặc xóa ảnh trước.');
  await adminDb().doc(`${FOLDERS}/${id}`).delete(); return { ok: true };
}

export async function uploadImage(c: Ctx, raw: unknown) {
  const p = parseUpload(raw); if (!p.ok) throw new HttpError(400, 'invalid', p.error); const v = p.value;
  if (v.folderId) await loadFolder(c, v.folderId);
  // Mã ảnh suy ra từ (người dùng, mã yêu cầu ngẫu nhiên): gửi lại cùng yêu cầu không tạo hai ảnh, và khó đoán từ bên ngoài.
  const id = createHash('sha256').update(`${c.uid}:${v.requestId}`).digest('hex').slice(0, 32), ref = adminDb().doc(`${IMGS}/${id}`);
  const ex = await ref.get(); if (ex.exists) return { id, src: imageUrl(id), duplicate: true };
  const img = decodeImage(v.dataUrl); if (!img.ok) throw new HttpError(400, 'invalid', img.error);
  await adminDb().doc(`${DATA}/${id}`).set({ organizationId: c.orgId, mime: img.value.mime, b64: img.value.b64 });
  await ref.set({ organizationId: c.orgId, folderId: v.folderId, name: v.name, nameFold: foldName(v.name), mime: img.value.mime, bytes: img.value.bytes, width: v.width, height: v.height, thumb: v.thumb, authorUid: c.uid, authorName: c.name, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
  await bump(v.folderId, 1); return { id, src: imageUrl(id) };
}
export async function renameOrMoveImage(c: Ctx, id: string, raw: unknown) {
  const i = await loadImage(c, id); if (!icn.manage(actor(c), i.authorUid)) throw new HttpError(403, 'forbidden', 'Bạn chỉ sửa được ảnh do mình tải lên.');
  const o = (raw && typeof raw === 'object' ? raw : {}) as { name?: unknown; folderId?: unknown }, patch: Record<string, unknown> = { updatedAt: FieldValue.serverTimestamp() };
  if (o.name !== undefined) { const nm = parseName(o.name, 'Tên ảnh'); if (!nm.ok) throw new HttpError(400, 'invalid', nm.error); patch.name = nm.value; patch.nameFold = foldName(nm.value); }
  let moved = false, to: string | null = i.folderId ?? null;
  if (o.folderId !== undefined) { to = typeof o.folderId === 'string' && o.folderId && o.folderId !== NO_FOLDER ? o.folderId : null; if (to) await loadFolder(c, to); if (to !== (i.folderId ?? null)) { patch.folderId = to; moved = true; } }
  await adminDb().doc(`${IMGS}/${id}`).update(patch);
  if (moved) { await bump(i.folderId, -1); await bump(to, 1); }
  return { ok: true };
}
/** Các bài tài liệu đang dùng ảnh này (theo đường dẫn nội bộ trong nội dung). */
export async function imageUsage(orgId: string, id: string): Promise<string[]> {
  const s = await adminDb().collection(DOCS).where('organizationId', '==', orgId).limit(1000).get(), key = imageUrl(id);
  return s.docs.map(d => d.data() as { title?: string; html?: string; deletedAt?: unknown }).filter(d => !d.deletedAt && (d.html ?? '').includes(key)).map(d => String(d.title ?? '')).slice(0, 5);
}
export async function deleteImage(c: Ctx, id: string, force = false) {
  const i = await loadImage(c, id); if (!icn.manage(actor(c), i.authorUid)) throw new HttpError(403, 'forbidden', 'Bạn chỉ xóa được ảnh do mình tải lên.');
  if (!force) { const used = await imageUsage(c.orgId, id); if (used.length) throw new HttpError(409, 'in-use', `Ảnh đang được dùng trong: ${used.map(t => `“${t}”`).join(', ')}. Xóa ảnh sẽ làm các bài này mất ảnh.`); }
  await adminDb().doc(`${IMGS}/${id}`).delete(); await adminDb().doc(`${DATA}/${id}`).delete(); await bump(i.folderId, -1); return { ok: true };
}
/** Phục vụ nội dung ảnh. Thẻ <img> không gửi được token đăng nhập nên đường dẫn dựa vào mã ảnh ngẫu nhiên 128 bit (không đoán được). */
export async function getImageFile(id: string): Promise<Response> {
  if (!IMG_ID_RE.test(id)) throw nf('Không tìm thấy ảnh.');
  const d = (await adminDb().doc(`${DATA}/${id}`).get()).data() as { mime?: string; b64?: string } | undefined; if (!d?.b64 || !d.mime) throw nf('Không tìm thấy ảnh.');
  return new Response(new Uint8Array(Buffer.from(d.b64, 'base64')), { headers: { 'Content-Type': d.mime, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox", 'Content-Disposition': 'inline' } });
}
