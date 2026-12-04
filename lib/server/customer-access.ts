// Quyền với MỘT khách hàng cụ thể khi gắn bản ghi khác vào khách đó (cơ hội, báo giá, hợp đồng, công việc, yêu cầu chăm sóc).
// Khớp phạm vi xem khách hàng ở lib/customer-scope.ts / firestore.rules: nhân viên KD chỉ gắn vào khách của mình, Trưởng phòng: khách mình + khách của phòng mình.
import { adminDb } from './firebase-admin';
import { HttpError } from './errors';
import type { Ctx } from './auth';
import { CUSTOMER_COMPANY_ROLES } from '../customer-scope';

export interface CustomerOwnerInfo { ownerUid?: string | null; departmentId?: string | null }
/** Thuần: người dùng có được thao tác với khách có chủ sở hữu/phòng ban này không. `ownerDepartmentId` = phòng ban hiện tại của người phụ trách. */
export function canAccessCustomer(c: Pick<Ctx, 'uid' | 'role' | 'departmentId'>, cust: CustomerOwnerInfo, ownerDepartmentId: string | null = null): boolean {
  if ((CUSTOMER_COMPANY_ROLES as readonly string[]).includes(c.role)) return true;
  if (cust.ownerUid && cust.ownerUid === c.uid) return true;
  if (c.role === 'manager' && c.departmentId) return cust.departmentId === c.departmentId || ownerDepartmentId === c.departmentId;
  return false;
}
/** Khách không tồn tại / khác công ty: bỏ qua (các hàm gọi đã có kiểm tra riêng với thông báo "khách hàng không tồn tại"). */
export async function assertCustomerAccess(c: Ctx, customerId: string): Promise<void> {
  const d = (await adminDb().doc(`customers/${customerId}`).get()).data();
  if (!d || d.organizationId !== c.orgId || d.deletedAt) return;
  let ownerDep: string | null = null;
  if (c.role === 'manager' && d.ownerUid) ownerDep = ((await adminDb().doc(`users/${d.ownerUid}`).get()).data()?.departmentId ?? null) as string | null;
  if (!canAccessCustomer(c, { ownerUid: d.ownerUid, departmentId: d.departmentId ?? null }, ownerDep)) throw new HttpError(403, 'forbidden', 'Bạn chỉ được thao tác với khách hàng do mình (hoặc phòng mình) phụ trách.');
}
