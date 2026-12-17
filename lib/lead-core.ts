// Quy tắc Lead dùng chung máy chủ / trình duyệt — HÀM THUẦN, không Firebase.
import type { LeadStatus } from '@/types/lead';

export interface LeadActor { uid: string; role: string; departmentId: string | null }
export interface LeadOwnership { ownerUid: string; departmentId?: string | null }

export const LEAD_WRITE_ROLES = ['super_admin', 'director', 'manager', 'sales'];
const COMPANY = ['super_admin', 'director'];

/** Khớp phạm vi xem ở lib/customer-scope.ts (leadScopePlan) và firestore.rules (leadScope). */
export function canAccessLead(a: LeadActor, l: LeadOwnership): boolean {
  if (COMPANY.includes(a.role)) return true;
  if (a.role === 'manager') return l.ownerUid === a.uid || (!!a.departmentId && l.departmentId === a.departmentId);
  return a.role === 'sales' && l.ownerUid === a.uid;
}
/** Giao lại và xóa: Quản trị, Giám đốc, Trưởng phòng (trong phạm vi). */
export const canManageLead = (a: LeadActor, l: LeadOwnership) => a.role !== 'sales' && canAccessLead(a, l);
/** Người được nhận Lead: tài khoản đang hoạt động, thuộc nhóm kinh doanh; Trưởng phòng chỉ giao trong phòng mình. */
export function canReceiveLead(a: LeadActor, u: { uid: string; role: string; status: string; departmentId: string | null }): boolean {
  if (u.status !== 'active' || !LEAD_WRITE_ROLES.includes(u.role)) return false;
  if (COMPANY.includes(a.role)) return true;
  return a.role === 'manager' && (u.uid === a.uid || (!!a.departmentId && u.departmentId === a.departmentId));
}
const NEXT: Record<LeadStatus, LeadStatus[]> = { new: ['contacting', 'lost'], contacting: ['qualified', 'lost'], qualified: ['lost'], lost: ['new'], converted: [] };
export const canMoveStatus = (from: LeadStatus, to: LeadStatus) => !!NEXT[from]?.includes(to);

export const CARE_TYPES = { call: 'Gọi điện', message: 'Nhắn tin', email: 'Email', meeting: 'Gặp mặt', note: 'Ghi chú' } as const;
export type CareType = keyof typeof CARE_TYPES;
export const HISTORY_META: Record<string, [string, string]> = {
  call: ['Gọi điện', '#3b82f6'], message: ['Nhắn tin', '#06b6d4'], email: ['Email', '#6366f1'], meeting: ['Gặp mặt', '#10b981'], note: ['Ghi chú', '#f59e0b'],
  created: ['Tiếp nhận Lead', '#94a3b8'], updated: ['Sửa thông tin', '#64748b'], status: ['Đổi trạng thái', '#8b5cf6'], assigned: ['Giao lại', '#f97316'], converted: ['Chuyển đổi', '#059669'],
};
