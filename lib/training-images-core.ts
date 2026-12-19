// Thư viện ảnh của Tài liệu đào tạo: kiểu dữ liệu, kiểm tra đầu vào (dùng chung giao diện và máy chủ).
import { foldVi, isLockRole } from './training-core';

export const IMG_URL_PREFIX = '/api/training/images/';
export const imageUrl = (id: string) => `${IMG_URL_PREFIX}${id}`;
export const IMG_ID_RE = /^[a-f0-9]{32}$/;
export const MAX_IMG_BYTES = 700_000; // dưới giới hạn 1 MB của một bản ghi Firestore sau khi mã hóa base64
export const MAX_THUMB_CHARS = 14_000;
export const MAX_FOLDER_DEPTH = 3;
export const NO_FOLDER = 'root';

export interface ImgActor { uid: string; role: string }
export const icn = {
  /** Ảnh/thư mục: người tạo hoặc Quản trị viên/Giám đốc được đổi tên, chuyển, xóa. */
  manage: (a: ImgActor, ownerUid: string) => isLockRole(a.role) || a.uid === ownerUid,
};
export interface FolderDto { id: string; name: string; parentId: string | null; count: number; can: { rename: boolean; remove: boolean } }
export interface ImageDto { id: string; src: string; name: string; folderId: string | null; bytes: number; width: number; height: number; thumb: string; authorName: string; createdAt: string | null; can: { rename: boolean; remove: boolean } }
export interface LibraryDto { folders: FolderDto[]; images: ImageDto[]; more: boolean }

type R<T> = { ok: true; value: T } | { ok: false; error: string };
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
export function parseName(raw: unknown, what = 'Tên'): R<string> {
  const s = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
  if (!s) return { ok: false, error: `${what} không được để trống.` };
  if (s.length > 120) return { ok: false, error: `${what} tối đa 120 ký tự.` };
  if (/[\\/<>]/.test(s)) return { ok: false, error: `${what} không được chứa ký tự \\ / < >.` };
  return { ok: true, value: s };
}
export const foldName = (s: string) => foldVi(s).replace(/\s+/g, ' ');

const MIME_OK = ['image/webp', 'image/jpeg', 'image/png', 'image/gif'];
/** Đọc “data URL” ảnh, kiểm tra loại tệp thật qua chữ ký đầu tệp (không tin phần khai báo). */
export function decodeImage(dataUrl: string, maxBytes = MAX_IMG_BYTES): R<{ mime: string; b64: string; bytes: number }> {
  const m = /^data:(image\/[a-z]+);base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  if (!m || !MIME_OK.includes(m[1])) return { ok: false, error: 'Chỉ nhận ảnh WebP, JPEG, PNG hoặc GIF.' };
  const buf = Buffer.from(m[2], 'base64'); if (buf.length > maxBytes) return { ok: false, error: `Ảnh quá lớn sau khi nén (tối đa ${Math.round(maxBytes / 1000)} KB).` };
  const head = buf.subarray(0, 12), hex = head.toString('hex');
  const real = hex.startsWith('ffd8ff') ? 'image/jpeg' : hex.startsWith('89504e47') ? 'image/png' : head.toString('latin1', 0, 4) === 'GIF8' ? 'image/gif' : head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'WEBP' ? 'image/webp' : '';
  if (!real || real !== m[1]) return { ok: false, error: 'Nội dung tệp không đúng định dạng ảnh.' };
  return { ok: true, value: { mime: real, b64: m[2], bytes: buf.length } };
}

export interface UploadInput { requestId: string; folderId: string | null; name: string; dataUrl: string; thumb: string; width: number; height: number }
export function parseUpload(raw: unknown): R<UploadInput> {
  const o = obj(raw), rid = typeof o.requestId === 'string' ? o.requestId : '';
  if (!/^[\w-]{16,64}$/.test(rid)) return { ok: false, error: 'Thiếu mã yêu cầu.' };
  const nm = parseName(o.name, 'Tên ảnh'); if (!nm.ok) return nm;
  if (typeof o.dataUrl !== 'string') return { ok: false, error: 'Thiếu dữ liệu ảnh.' }; const img = decodeImage(o.dataUrl); if (!img.ok) return img;
  const th = typeof o.thumb === 'string' ? o.thumb : '';
  if (th.length > MAX_THUMB_CHARS || !/^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(th)) return { ok: false, error: 'Ảnh thu nhỏ không hợp lệ.' };
  const dim = (v: unknown) => (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 10000 ? (v as number) : 0);
  const w = dim(o.width), h = dim(o.height); if (!w || !h) return { ok: false, error: 'Kích thước ảnh không hợp lệ.' };
  const f = typeof o.folderId === 'string' && o.folderId && o.folderId !== NO_FOLDER ? o.folderId : null;
  return { ok: true, value: { requestId: rid, folderId: f, name: nm.value, dataUrl: o.dataUrl, thumb: th, width: w, height: h } };
}
