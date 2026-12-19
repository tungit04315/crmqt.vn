// Tài liệu đào tạo: kiểu dữ liệu, quyền và kiểm tra dữ liệu (thuần, dùng chung giữa máy chủ và giao diện).
import { htmlToText, sanitizeHtml } from './training-sanitize';

type R<T> = { ok: true; value: T } | { ok: false; error: string };
export const DOC_STATUS = ['draft', 'published'] as const;
export type DocStatus = (typeof DOC_STATUS)[number];
export const DOC_STATUS_LABEL: Record<DocStatus, string> = { draft: 'Bản nháp', published: 'Đã xuất bản' };
export const MAX_HTML = 900_000; // giữ dưới giới hạn 1 MB của một bản ghi Firestore (ảnh WebP nhúng trực tiếp trong bài)
export const DEFAULT_CATEGORIES = ['Tài liệu sản phẩm', 'Tài liệu dịch vụ', 'Kịch bản gọi điện', 'Kịch bản tư vấn', 'Quy trình tư vấn dịch vụ'];

/** Vai trò được khóa tài liệu, sửa tài liệu bị khóa và quản lý danh mục. */
export const LOCK_ROLES = ['super_admin', 'director'];
export const isLockRole = (role: string) => LOCK_ROLES.includes(role);
export interface TActor { uid: string; role: string }
export interface TOwned { status: DocStatus; locked: boolean; authorUid: string }
export const tcan = {
  /** Bản nháp chỉ tác giả và Quản trị viên/Giám đốc thấy. */
  view: (a: TActor, d: TOwned) => d.status === 'published' || d.authorUid === a.uid || isLockRole(a.role),
  /** Mọi vai trò sửa được, trừ tài liệu bị khóa (chỉ Quản trị viên/Giám đốc). */
  edit: (a: TActor, d: TOwned) => tcan.view(a, d) && (!d.locked || isLockRole(a.role)),
  remove: (a: TActor, d: TOwned) => isLockRole(a.role) || (d.authorUid === a.uid && !d.locked),
  lock: (a: TActor) => isLockRole(a.role),
  /** Ghim đầu danh sách và xem ai đã đọc: Quản trị viên/Giám đốc. */
  pin: (a: TActor) => isLockRole(a.role),
  seeReaders: (a: TActor) => isLockRole(a.role),
  manageCategory: (a: TActor) => isLockRole(a.role),
};

export interface TrainingDocInput { title: string; summary: string; categoryId: string; tags: string[]; status: DocStatus; locked: boolean; html: string }
export function parseDocInput(raw: unknown): R<TrainingDocInput> {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, s = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const title = s(b.title), summary = s(b.summary), categoryId = s(b.categoryId);
  if (!title) return { ok: false, error: 'Vui lòng nhập tiêu đề tài liệu.' };
  if (title.length > 200) return { ok: false, error: 'Tiêu đề tối đa 200 ký tự.' };
  if (summary.length > 500) return { ok: false, error: 'Mô tả ngắn tối đa 500 ký tự.' };
  if (!categoryId) return { ok: false, error: 'Vui lòng chọn danh mục.' };
  const status = b.status === 'published' ? 'published' : b.status === 'draft' ? 'draft' : null; if (!status) return { ok: false, error: 'Trạng thái không hợp lệ.' };
  const tagsIn = Array.isArray(b.tags) ? b.tags : [], tags: string[] = [];
  for (const t of tagsIn) { const x = s(t).replace(/\s+/g, ' '); if (!x) continue; if (x.length > 30) return { ok: false, error: 'Mỗi thẻ tối đa 30 ký tự.' }; if (!tags.some(y => y.toLowerCase() === x.toLowerCase())) tags.push(x); }
  if (tags.length > 10) return { ok: false, error: 'Tối đa 10 thẻ.' };
  const rawHtml = typeof b.html === 'string' ? b.html : '';
  if (rawHtml.length > MAX_HTML * 1.3) return { ok: false, error: 'Nội dung quá lớn. Hãy giảm số ảnh hoặc chia thành nhiều tài liệu.' };
  const html = sanitizeHtml(rawHtml);
  if (html.length > MAX_HTML) return { ok: false, error: 'Nội dung quá lớn (tối đa khoảng 900 KB, ảnh nhúng cũng được tính). Hãy giảm số ảnh hoặc chia thành nhiều tài liệu.' };
  if (status === 'published' && !htmlToText(html) && !/<(img|iframe|table)\b/.test(html)) return { ok: false, error: 'Tài liệu chưa có nội dung — hãy soạn nội dung trước khi xuất bản.' };
  return { ok: true, value: { title, summary, categoryId, tags, status, locked: b.locked === true, html } };
}
export function parseCategoryName(raw: unknown): R<string> {
  const n = (raw && typeof raw === 'object' && typeof (raw as { name?: unknown }).name === 'string' ? (raw as { name: string }).name : '').trim().replace(/\s+/g, ' ');
  if (!n) return { ok: false, error: 'Vui lòng nhập tên danh mục.' };
  return n.length > 60 ? { ok: false, error: 'Tên danh mục tối đa 60 ký tự.' } : { ok: true, value: n };
}
/** Văn bản thuần dùng cho tìm kiếm (không dấu, chữ thường) và đoạn trích. */
export const foldVi = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
export const searchTextOf = (d: { title: string; summary: string; tags: string[]; html: string }) => foldVi(`${d.title} ${d.summary} ${d.tags.join(' ')} ${htmlToText(d.html)}`).replace(/\s+/g, ' ').trim().slice(0, 30_000);

export type ReadState = 'read' | 'unread' | 'updated';
export interface HistoryItemDto { version: number; title: string; status: DocStatus; savedByName: string; savedAt: string | null }
export interface ReaderDto { uid: string; name: string; version: number; readAt: string | null; current: boolean }
export interface CategoryDto { id: string; name: string; order: number; count: number }
export interface DocListDto { id: string; title: string; summary: string; categoryId: string; categoryName: string; tags: string[]; status: DocStatus; locked: boolean; pinned: boolean; read: ReadState; authorUid: string; authorName: string; updatedAt: string | null; updatedByName: string; can: { edit: boolean; remove: boolean; pin: boolean; readers: boolean } }
export interface DocDetailDto extends DocListDto { html: string; version: number; createdAt: string | null }
