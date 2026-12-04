import { collection, doc, getDoc, getDocs, query, runTransaction, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import type { Customer, CustomerInput } from '@/types/customer';
import type { UserProfile } from '@/types/user';
import { api } from '@/lib/api';
import { customerScopePlan } from '@/lib/customer-scope';

const col = () => collection(db, 'customers');

/** Danh sách khách hàng THEO PHẠM VI của người dùng (xem lib/customer-scope.ts). Quy tắc Firestore cũng chặn ở phía máy chủ nên truy vấn phải có đúng ràng buộc. */
export async function listCustomers(p: UserProfile): Promise<Customer[]> {
  const snaps = await Promise.all(customerScopePlan(p).map(q => getDocs(query(col(), where('organizationId', '==', p.organizationId),
    ...(q.ownerUid ? [where('ownerUid', '==', q.ownerUid)] : []), ...(q.departmentId ? [where('departmentId', '==', q.departmentId)] : [])))));
  const byId = new Map<string, Customer>(); for (const s of snaps) for (const d of s.docs) byId.set(d.id, { id: d.id, ...d.data() } as Customer);
  return [...byId.values()].filter(c => !c.deletedAt).sort((a, b) => (b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0));
}

export async function getCustomer(id: string, org: string): Promise<Customer | null> {
  const s = await getDoc(doc(db, 'customers', id));
  if (!s.exists()) return null;
  const c = { id: s.id, ...s.data() } as Customer;
  return c.organizationId === org && !c.deletedAt ? c : null;
}

/** Kiểm tra trùng MST / SĐT / email TRÊN TOÀN CÔNG TY (máy chủ), chỉ trả về mã + tên khách để báo "nghi trùng" — không lộ thêm dữ liệu khác. */
export async function findDuplicate(_org: string, v: CustomerInput, excludeId?: string): Promise<Pick<Customer, 'id' | 'code' | 'name'> | null> {
  const r = await api<{ duplicate: Pick<Customer, 'id' | 'code' | 'name'> | null }>('/api/customers/duplicate', { method: 'POST', json: { taxCode: v.taxCode, phone: v.phone, email: v.email, excludeId: excludeId ?? null } });
  return r.duplicate;
}

export async function createCustomer(p: UserProfile, v: CustomerInput): Promise<string> {
  const ref = doc(col()); const counter = doc(db, 'counters', `${p.organizationId}_customer`);
  await runTransaction(db, async tx => {
    const n = ((await tx.get(counter)).data()?.value ?? 0) + 1; // mã tự sinh, không trùng
    tx.set(counter, { value: n });
    tx.set(ref, { ...v, code: `KH${String(n).padStart(5, '0')}`, organizationId: p.organizationId,
      ownerUid: p.uid, ownerName: p.displayName, departmentId: p.departmentId ?? null, createdBy: p.uid, updatedBy: p.uid,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(), deletedAt: null });
  });
  return ref.id;
}

export const updateCustomer = (p: UserProfile, id: string, v: CustomerInput) =>
  updateDoc(doc(db, 'customers', id), { ...v, updatedBy: p.uid, updatedAt: serverTimestamp() });

export const softDeleteCustomer = (p: UserProfile, id: string) =>
  updateDoc(doc(db, 'customers', id), { deletedAt: serverTimestamp(), updatedBy: p.uid, updatedAt: serverTimestamp() });
