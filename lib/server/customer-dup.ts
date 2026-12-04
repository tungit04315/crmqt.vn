// Kiểm tra khách hàng nghi trùng (MST / SĐT / email) trên TOÀN công ty. Chạy ở máy chủ vì nhân viên KD chỉ đọc được khách của mình,
// nhưng vẫn cần biết "khách này đã có người phụ trách". Chỉ trả mã + tên, không trả thêm dữ liệu.
import { adminDb } from './firebase-admin';
import { HttpError } from './errors';
import type { Ctx } from './auth';

const WRITE_ROLES = ['super_admin', 'director', 'manager', 'sales'];
export async function findCustomerDuplicate(c: Ctx, raw: unknown) {
  if (!WRITE_ROLES.includes(c.role)) throw new HttpError(403, 'forbidden', 'Bạn không có quyền thao tác khách hàng.');
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, s = (k: string) => (typeof b[k] === 'string' ? (b[k] as string).trim() : '');
  const excludeId = typeof b.excludeId === 'string' ? b.excludeId : null;
  for (const f of ['taxCode', 'phone', 'email'] as const) {
    const val = s(f); if (!val || val.length > 200) continue;
    const snap = await adminDb().collection('customers').where('organizationId', '==', c.orgId).where(f, '==', val).limit(10).get();
    const hit = snap.docs.find(d => !d.data().deletedAt && d.id !== excludeId);
    if (hit) return { duplicate: { id: hit.id, code: (hit.data().code ?? '') as string, name: (hit.data().name ?? '') as string } };
  }
  return { duplicate: null };
}

/** Kiểm tra Lead nghi trùng (SĐT / email) trên toàn công ty; chỉ trả mã + tên. */
export async function findLeadDuplicate(c: Ctx, raw: unknown) {
  if (!WRITE_ROLES.includes(c.role)) throw new HttpError(403, 'forbidden', 'Bạn không có quyền thao tác Lead.');
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, s = (k: string) => (typeof b[k] === 'string' ? (b[k] as string).trim() : '');
  for (const f of ['phone', 'email'] as const) {
    const val = s(f); if (!val || val.length > 200) continue;
    const snap = await adminDb().collection('leads').where('organizationId', '==', c.orgId).where(f, '==', val).limit(10).get();
    const hit = snap.docs.find(d => !d.data().deletedAt);
    if (hit) return { duplicate: { code: (hit.data().code ?? '') as string, name: (hit.data().name ?? '') as string } };
  }
  return { duplicate: null };
}
