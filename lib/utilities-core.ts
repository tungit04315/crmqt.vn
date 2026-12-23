// Tiện ích: đường link công cụ dùng chung cho cả công ty. Kiểu dữ liệu, quyền và kiểm tra dữ liệu (thuần, dùng chung máy chủ và giao diện).
type R<T> = { ok: true; value: T } | { ok: false; error: string };

export const UTIL_STATUS = ['active', 'paused', 'hidden'] as const;
export type UtilStatus = (typeof UTIL_STATUS)[number];
/** Đang hoạt động: mở được. Tạm dừng: mọi người thấy nhưng mờ, không mở được. Đã ẩn: chỉ người quản lý thấy. */
export const UTIL_STATUS_LABEL: Record<UtilStatus, string> = { active: 'Đang hoạt động', paused: 'Tạm dừng', hidden: 'Đã ẩn' };

/** Vai trò quản lý tiện ích và danh mục (Quản trị viên, Giám đốc). */
export const MANAGE_ROLES = ['super_admin', 'director'];
export const ucan = { manage: (role: string) => MANAGE_ROLES.includes(role) };

export const CAT_COLORS = ['blue', 'emerald', 'amber', 'violet', 'rose', 'cyan', 'slate'] as const;
export type CatColor = (typeof CAT_COLORS)[number];
export const CAT_TONE: Record<CatColor, string> = {
  blue: 'bg-blue-50 text-blue-700', emerald: 'bg-emerald-50 text-emerald-700', amber: 'bg-amber-50 text-amber-700', violet: 'bg-violet-50 text-violet-700',
  rose: 'bg-rose-50 text-rose-700', cyan: 'bg-cyan-50 text-cyan-700', slate: 'bg-slate-100 text-slate-600',
};
export const DEFAULT_UTIL_CATEGORIES: { name: string; color: CatColor }[] = [
  { name: 'Công cụ văn phòng', color: 'blue' }, { name: 'Công cụ làm việc', color: 'cyan' }, { name: 'Liên lạc', color: 'emerald' },
  { name: 'Thiết kế', color: 'rose' }, { name: 'AI & Trợ lý', color: 'violet' }, { name: 'Tiện ích khác', color: 'slate' },
];

export const MAX_UTILITIES = 500, MAX_CATEGORIES = 30, MAX_BULK = 100;

export interface CategoryDto { id: string; name: string; color: CatColor; order: number; count: number }
export interface UtilityDto { id: string; name: string; url: string; description: string; categoryId: string; categoryName: string; categoryColor: CatColor; status: UtilStatus; updatedAt: string | null }
export interface UtilityInput { name: string; url: string; description: string; categoryId: string; status: UtilStatus }

export const foldVi = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

/** Chuẩn hóa đường link: tự thêm https:// khi người dùng gõ thiếu; chỉ nhận http/https, có tên miền hợp lệ, không chứa tài khoản/mật khẩu. */
export function normalizeUrl(raw: unknown): R<string> {
  let s = typeof raw === 'string' ? raw.trim() : '';
  if (!s) return { ok: false, error: 'Vui lòng nhập đường link.' };
  if (s.length > 500) return { ok: false, error: 'Đường link tối đa 500 ký tự.' };
  if (/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^https?:\/\//i.test(s)) return { ok: false, error: 'Chỉ chấp nhận đường link http:// hoặc https://.' };
  if (!/^https?:\/\//i.test(s)) s = `https://${s.replace(/^\/+/, '')}`;
  let u: URL; try { u = new URL(s); } catch { return { ok: false, error: 'Đường link không hợp lệ.' }; }
  if (u.username || u.password) return { ok: false, error: 'Đường link không được chứa tài khoản hoặc mật khẩu.' };
  if (!/^[a-z0-9.-]+$/i.test(u.hostname) || !u.hostname.includes('.')) return { ok: false, error: 'Tên miền của đường link không hợp lệ.' };
  return { ok: true, value: u.toString() };
}
export const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
/** Biểu tượng website do Google cung cấp (trình duyệt tự gọi); giao diện có chữ cái đầu dự phòng khi không tải được. */
export const faviconOf = (url: string) => { const h = hostOf(url); return h ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(h)}&sz=64` : ''; };

export function parseUtilityInput(raw: unknown): R<UtilityInput> {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, s = (v: unknown) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '');
  const name = s(b.name), description = s(b.description), categoryId = typeof b.categoryId === 'string' ? b.categoryId.trim() : '';
  if (!name) return { ok: false, error: 'Vui lòng nhập tên tiện ích.' };
  if (name.length > 80) return { ok: false, error: 'Tên tiện ích tối đa 80 ký tự.' };
  if (description.length > 200) return { ok: false, error: 'Mô tả tối đa 200 ký tự.' };
  if (!categoryId) return { ok: false, error: 'Vui lòng chọn danh mục.' };
  const status = (b.status ?? 'active') as UtilStatus; if (!UTIL_STATUS.includes(status)) return { ok: false, error: 'Trạng thái không hợp lệ.' };
  const u = normalizeUrl(b.url); if (!u.ok) return u;
  return { ok: true, value: { name, url: u.value, description, categoryId, status } };
}
export function parseCategoryInput(raw: unknown, requireName = true): R<{ name: string; color?: CatColor }> {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, name = typeof b.name === 'string' ? b.name.trim().replace(/\s+/g, ' ') : '';
  if (requireName && !name) return { ok: false, error: 'Vui lòng nhập tên danh mục.' };
  if (name.length > 40) return { ok: false, error: 'Tên danh mục tối đa 40 ký tự.' };
  if (b.color !== undefined && !CAT_COLORS.includes(b.color as CatColor)) return { ok: false, error: 'Màu danh mục không hợp lệ.' };
  return { ok: true, value: { name, color: b.color as CatColor | undefined } };
}
export function parseBulk(raw: unknown): R<{ ids: string[]; action: UtilStatus | 'delete' }> {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const ids = Array.isArray(b.ids) ? [...new Set(b.ids.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 128))] : [];
  if (!ids.length) return { ok: false, error: 'Chưa chọn tiện ích nào.' };
  if (ids.length > MAX_BULK) return { ok: false, error: `Mỗi lần chỉ thao tác tối đa ${MAX_BULK} tiện ích.` };
  const action = b.action as UtilStatus | 'delete'; if (action !== 'delete' && !UTIL_STATUS.includes(action)) return { ok: false, error: 'Thao tác không hợp lệ.' };
  return { ok: true, value: { ids, action } };
}
