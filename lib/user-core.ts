// Quản lý tài khoản & phòng ban — HÀM THUẦN (kiểm tra dữ liệu + quy tắc ai được làm gì). Quyền thật được kiểm tra lại ở máy chủ.
export const ROLES = ['super_admin', 'director', 'manager', 'sales', 'operations', 'accountant', 'customer_service'] as const;
export type RoleKey = (typeof ROLES)[number];
export const STATUSES = ['active', 'inactive', 'suspended'] as const;
export type StatusKey = (typeof STATUSES)[number];
export const ROLE_LABEL: Record<RoleKey, string> = { super_admin: 'Quản trị viên', director: 'Giám đốc', manager: 'Trưởng phòng', sales: 'Nhân viên kinh doanh', operations: 'Vận hành', accountant: 'Kế toán', customer_service: 'Chăm sóc khách hàng' };
export const ROLE_SCOPE: Record<RoleKey, string> = {
  super_admin: 'Toàn công ty · mọi chức năng · quản lý tài khoản', director: 'Toàn công ty · quản lý tài khoản (trừ Quản trị viên)', manager: 'Dữ liệu của phòng ban mình',
  sales: 'Chỉ dữ liệu của chính mình', operations: 'Theo phân hệ vận hành', accountant: 'Thu chi, công nợ, báo cáo tài chính', customer_service: 'Chăm sóc khách hàng, yêu cầu hỗ trợ',
};
export const STATUS_LABEL: Record<StatusKey, string> = { active: 'Đang hoạt động', inactive: 'Chưa kích hoạt', suspended: 'Đã khóa' };
/** Vai trò phải thuộc một phòng ban thì mới có phạm vi dữ liệu đúng. */
export const NEEDS_DEPARTMENT: RoleKey[] = ['manager', 'sales'];
export const USER_ADMIN_ROLES: string[] = ['super_admin', 'director'];

export const canManageUsers = (role: string) => USER_ADMIN_ROLES.includes(role);
/** Vai trò mà người thao tác được phép GÁN / SỬA. Giám đốc không được đụng tới Quản trị viên. */
export const assignableRoles = (actorRole: string): RoleKey[] => (actorRole === 'super_admin' ? [...ROLES] : actorRole === 'director' ? ROLES.filter(r => r !== 'super_admin') : []);
export const canEditTarget = (actorRole: string, targetRole: string) => canManageUsers(actorRole) && (actorRole === 'super_admin' || targetRole !== 'super_admin');

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const isRole = (v: string): v is RoleKey => (ROLES as readonly string[]).includes(v);
const isStatus = (v: string): v is StatusKey => (STATUSES as readonly string[]).includes(v);
type R<T> = { ok: true; value: T } | { ok: false; error: string };

export interface NewUser { email: string; displayName: string; phoneNumber: string | null; role: RoleKey; departmentId: string | null; position: string | null }
export function parseNewUser(raw: unknown): R<NewUser> {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const email = str(b.email).toLowerCase(), displayName = str(b.displayName), phone = str(b.phoneNumber), role = str(b.role), dep = str(b.departmentId), position = str(b.position);
  if (!EMAIL.test(email) || email.length > 120) return { ok: false, error: 'Email không hợp lệ.' };
  if (displayName.length < 2 || displayName.length > 80) return { ok: false, error: 'Họ tên phải từ 2 đến 80 ký tự.' };
  if (phone && !/^[0-9+().\s-]{8,20}$/.test(phone)) return { ok: false, error: 'Số điện thoại không hợp lệ.' };
  if (!isRole(role)) return { ok: false, error: 'Vai trò không hợp lệ.' };
  if (position.length > 80) return { ok: false, error: 'Chức danh tối đa 80 ký tự.' };
  if (NEEDS_DEPARTMENT.includes(role) && !dep) return { ok: false, error: `Vai trò "${ROLE_LABEL[role]}" cần chọn phòng ban.` };
  return { ok: true, value: { email, displayName, phoneNumber: phone || null, role, departmentId: dep || null, position: position || null } };
}

export interface UserPatch { displayName?: string; phoneNumber?: string | null; role?: RoleKey; departmentId?: string | null; position?: string | null; status?: StatusKey }
export function parseUserPatch(raw: unknown): R<UserPatch> {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, out: UserPatch = {};
  if ('displayName' in b) { const v = str(b.displayName); if (v.length < 2 || v.length > 80) return { ok: false, error: 'Họ tên phải từ 2 đến 80 ký tự.' }; out.displayName = v; }
  if ('phoneNumber' in b) { const v = str(b.phoneNumber); if (v && !/^[0-9+().\s-]{8,20}$/.test(v)) return { ok: false, error: 'Số điện thoại không hợp lệ.' }; out.phoneNumber = v || null; }
  if ('role' in b) { const v = str(b.role); if (!isRole(v)) return { ok: false, error: 'Vai trò không hợp lệ.' }; out.role = v; }
  if ('departmentId' in b) out.departmentId = str(b.departmentId) || null;
  if ('position' in b) { const v = str(b.position); if (v.length > 80) return { ok: false, error: 'Chức danh tối đa 80 ký tự.' }; out.position = v || null; }
  if ('status' in b) { const v = str(b.status); if (!isStatus(v)) return { ok: false, error: 'Trạng thái không hợp lệ.' }; out.status = v; }
  if (!Object.keys(out).length) return { ok: false, error: 'Không có thay đổi nào.' };
  return { ok: true, value: out };
}
export function parseDepartment(raw: unknown): R<{ name: string }> {
  const name = str(raw && typeof raw === 'object' ? (raw as Record<string, unknown>).name : '').replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 80) return { ok: false, error: 'Tên phòng ban phải từ 2 đến 80 ký tự.' };
  return { ok: true, value: { name } };
}
export const isManageRole = (role: string) => USER_ADMIN_ROLES.includes(role);
