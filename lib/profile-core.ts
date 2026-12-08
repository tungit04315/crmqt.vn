// Logic thuần cho Hồ sơ cá nhân & Tùy chọn của tôi: kiểm tra dữ liệu người dùng tự sửa. KHÔNG phụ thuộc Firebase/trình duyệt.
type R<T> = { ok: true; value: T } | { ok: false; error: string };

export const NOTIFY_KINDS = [
  { key: 'task', label: 'Công việc' }, { key: 'contract', label: 'Hợp đồng' }, { key: 'receivable', label: 'Công nợ / thu tiền' }, { key: 'quotation', label: 'Báo giá' },
  { key: 'opportunity', label: 'Cơ hội bán hàng' }, { key: 'care', label: 'Chăm sóc khách hàng' }, { key: 'event', label: 'Lịch hẹn & cuộc họp' },
] as const;
export type NotifyKind = (typeof NOTIFY_KINDS)[number]['key'];
export const LANDING_PAGES = [{ value: '/dashboard', label: 'Tổng quan' }, { value: '/notifications', label: 'Thông báo & Lịch' }, { value: '/tasks', label: 'Công việc' }] as const;
export const CAL_VIEWS = [{ key: 'month', label: 'Tháng' }, { key: 'week', label: 'Tuần' }, { key: 'day', label: 'Ngày' }, { key: 'agenda', label: 'Danh sách' }] as const;
export type CalView = (typeof CAL_VIEWS)[number]['key'];

/** Tùy chọn riêng từng người. `notifyOff` lưu các loại đã TẮT (loại mới thêm sau này mặc định là bật). */
export interface Prefs { notifyOff: NotifyKind[]; calendarView: CalView; calendarMineOnly: boolean; landing: string; sidebarCollapsed: boolean }
export const DEFAULT_PREFS: Prefs = { notifyOff: [], calendarView: 'month', calendarMineOnly: true, landing: '/dashboard', sidebarCollapsed: false };

const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, unknown>;
const KINDS = NOTIFY_KINDS.map(k => k.key) as string[];

/** Đọc tùy chọn đã lưu một cách khoan dung: thiếu / sai kiểu → dùng mặc định. */
export function normalizePrefs(raw: unknown): Prefs {
  const b = obj(raw);
  return {
    notifyOff: Array.isArray(b.notifyOff) ? ([...new Set(b.notifyOff.filter((x): x is string => typeof x === 'string' && KINDS.includes(x)))] as NotifyKind[]) : [],
    calendarView: CAL_VIEWS.some(v => v.key === b.calendarView) ? (b.calendarView as CalView) : DEFAULT_PREFS.calendarView,
    calendarMineOnly: typeof b.calendarMineOnly === 'boolean' ? b.calendarMineOnly : DEFAULT_PREFS.calendarMineOnly,
    landing: LANDING_PAGES.some(l => l.value === b.landing) ? (b.landing as string) : DEFAULT_PREFS.landing,
    sidebarCollapsed: b.sidebarCollapsed === true,
  };
}
/** Kiểm tra nghiêm ngặt dữ liệu gửi lên. */
export function parsePrefs(raw: unknown): R<Prefs> {
  const b = obj(raw);
  if (!Array.isArray(b.notifyOff) || b.notifyOff.some(x => typeof x !== 'string' || !KINDS.includes(x))) return { ok: false, error: 'Danh sách loại thông báo không hợp lệ.' };
  if (!CAL_VIEWS.some(v => v.key === b.calendarView)) return { ok: false, error: 'Kiểu xem lịch không hợp lệ.' };
  if (typeof b.calendarMineOnly !== 'boolean' || typeof b.sidebarCollapsed !== 'boolean') return { ok: false, error: 'Tùy chọn không hợp lệ.' };
  if (!LANDING_PAGES.some(l => l.value === b.landing)) return { ok: false, error: 'Màn hình mở đầu không hợp lệ.' };
  return { ok: true, value: normalizePrefs(b) };
}

export const AVATAR_MAX_CHARS = 80_000;
const AVATAR_MAGIC: Record<string, string> = { jpeg: '/9j/', png: 'iVBOR', webp: 'UklGR' };
export function isAvatarDataUrl(v: unknown): v is string {
  if (typeof v !== 'string' || v.length > AVATAR_MAX_CHARS) return false;
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(v);
  return !!m && m[2].startsWith(AVATAR_MAGIC[m[1]]); // kiểm tra cả "chữ ký" tệp, không chỉ tin phần khai báo kiểu
}

export interface ProfilePatch { displayName?: string; phoneNumber?: string | null; avatarUrl?: string | null; preferences?: Prefs }
/** Người dùng chỉ được tự sửa: họ tên, số điện thoại, ảnh đại diện, tùy chọn. Mọi trường khác (email, vai trò, phòng ban, chức vụ, trạng thái) bị bỏ qua. */
export function parseProfilePatch(raw: unknown): R<ProfilePatch> {
  const b = obj(raw), out: ProfilePatch = {};
  if (b.displayName !== undefined) {
    const n = typeof b.displayName === 'string' ? b.displayName.trim().replace(/\s+/g, ' ') : '';
    if (n.length < 2 || n.length > 80) return { ok: false, error: 'Họ tên phải từ 2 đến 80 ký tự.' };
    out.displayName = n;
  }
  if (b.phoneNumber !== undefined) {
    if (b.phoneNumber === null || (typeof b.phoneNumber === 'string' && !b.phoneNumber.trim())) out.phoneNumber = null;
    else {
      const p = typeof b.phoneNumber === 'string' ? b.phoneNumber.trim() : '', digits = p.replace(/\D/g, '');
      if (!/^\+?[0-9 .\-()]+$/.test(p) || digits.length < 8 || digits.length > 15) return { ok: false, error: 'Số điện thoại không hợp lệ (8–15 chữ số).' };
      out.phoneNumber = p;
    }
  }
  if (b.avatarUrl !== undefined) {
    if (b.avatarUrl === null) out.avatarUrl = null;
    else if (isAvatarDataUrl(b.avatarUrl)) out.avatarUrl = b.avatarUrl;
    else return { ok: false, error: 'Ảnh đại diện phải là ảnh JPG, PNG hoặc WebP đã thu nhỏ (tối đa khoảng 60 KB).' };
  }
  if (b.preferences !== undefined) { const p = parsePrefs(b.preferences); if (!p.ok) return p; out.preferences = p.value; }
  if (!Object.keys(out).length) return { ok: false, error: 'Không có nội dung cần cập nhật.' };
  return { ok: true, value: out };
}
