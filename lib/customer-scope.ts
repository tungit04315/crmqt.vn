// Phạm vi xem Khách hàng theo vai trò — dùng chung cho truy vấn phía trình duyệt. PHẢI khớp quy tắc trong firestore.rules (hàm custScope).
//   Quản trị/Giám đốc/Kế toán/Vận hành/CSKH: toàn công ty · Trưởng phòng: khách của phòng mình + khách mình phụ trách · Nhân viên KD: chỉ khách mình phụ trách.
export const CUSTOMER_COMPANY_ROLES = ['super_admin', 'director', 'accountant', 'operations', 'customer_service'] as const;
export interface ScopeQuery { ownerUid?: string; departmentId?: string }
export function customerScopePlan(p: { uid: string; role: string; departmentId: string | null }): ScopeQuery[] {
  if ((CUSTOMER_COMPANY_ROLES as readonly string[]).includes(p.role)) return [{}];
  if (p.role === 'manager') return p.departmentId ? [{ ownerUid: p.uid }, { departmentId: p.departmentId }] : [{ ownerUid: p.uid }];
  return [{ ownerUid: p.uid }]; // sales và mọi vai trò khác: chỉ khách của chính mình (mặc định an toàn)
}
export const canSeeCustomer = (p: { uid: string; role: string; departmentId: string | null }, c: { ownerUid?: string; departmentId?: string | null }) =>
  customerScopePlan(p).some(q => (!q.ownerUid && !q.departmentId) || (q.ownerUid && c.ownerUid === q.ownerUid) || (q.departmentId && c.departmentId === q.departmentId));

// Phạm vi xem Lead — khớp firestore.rules (leadScope). Kế toán/Vận hành/CSKH không xem Lead.
export function leadScopePlan(p: { uid: string; role: string; departmentId: string | null }): ScopeQuery[] {
  if (p.role === 'super_admin' || p.role === 'director') return [{}];
  if (p.role === 'manager') return p.departmentId ? [{ ownerUid: p.uid }, { departmentId: p.departmentId }] : [{ ownerUid: p.uid }];
  if (p.role === 'sales') return [{ ownerUid: p.uid }];
  return [];
}
