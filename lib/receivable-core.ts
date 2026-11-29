// Thu tiền & Công nợ: quy tắc nghiệp vụ THUẦN (không Firebase) dùng chung cho máy chủ, báo cáo và giao diện.
// Nguyên tắc: tiền là số nguyên VND; mỗi hợp đồng có đúng một kế hoạch thu (tổng các đợt = giá trị hợp đồng); khoản đã thu không bị xóa mà chỉ bị HỦY kèm lý do.
import type { PayMethod, PlanItem, RStatus } from '@/types/receivable';
import { addDaysStr, daysBetween, isDate } from './reports/period';

export const RECV_WRITE_ROLES = ['super_admin', 'director', 'accountant'];
export const RECV_VIEW_ROLES = ['super_admin', 'director', 'accountant', 'manager', 'sales'];
export const R_STATUS_LABEL: Record<RStatus, string> = { unpaid: 'Chưa thu', partial: 'Thu một phần', paid: 'Đã thu đủ', overdue: 'Quá hạn' };
export const METHOD_LABEL: Record<PayMethod, string> = { transfer: 'Chuyển khoản', cash: 'Tiền mặt', other: 'Khác' };
export const MAX_ITEMS = 12, MAX_AMOUNT = 10_000_000_000_000;

export type RScope = { kind: 'company' } | { kind: 'department'; departmentId: string } | { kind: 'own'; uid: string } | { kind: 'none'; reason: string };
export function recvScope(a: { uid: string; role: string; departmentId: string | null }): RScope {
  if (a.role === 'super_admin' || a.role === 'director' || a.role === 'accountant') return { kind: 'company' };
  if (a.role === 'manager') return a.departmentId ? { kind: 'department', departmentId: a.departmentId } : { kind: 'none', reason: 'Tài khoản chưa được gán phòng ban. Vui lòng liên hệ quản trị viên.' };
  if (a.role === 'sales') return { kind: 'own', uid: a.uid };
  return { kind: 'none', reason: 'Vai trò của bạn chưa được cấp quyền xem công nợ.' };
}
export const inRecvScope = (s: RScope, o: { ownerUid: string; departmentId: string | null }) =>
  s.kind === 'company' || (s.kind === 'department' && o.departmentId === s.departmentId) || (s.kind === 'own' && o.ownerUid === s.uid);

export const remainingOf = (amount: number, paid: number) => Math.max(0, amount - paid);
/** Quá hạn khi còn nợ và Hạn thu đã qua (hạn là ngày; hết ngày hạn mới tính quá hạn). */
export function receivableStatus(amount: number, paid: number, dueDate: string | null, today: string): RStatus {
  if (paid >= amount) return 'paid';
  if (dueDate && dueDate < today) return 'overdue';
  return paid > 0 ? 'partial' : 'unpaid';
}
export const overdueDays = (dueDate: string | null, remaining: number, today: string) => (remaining > 0 && dueDate && dueDate < today ? daysBetween(dueDate, today) : 0);

/** Nhóm tuổi nợ: theo số ngày quá hạn của phần còn nợ. */
export const AGING = [{ key: 'current', label: 'Chưa đến hạn' }, { key: 'd1_30', label: '1–30 ngày' }, { key: 'd31_60', label: '31–60 ngày' }, { key: 'd61_90', label: '61–90 ngày' }, { key: 'd90p', label: 'Trên 90 ngày' }] as const;
export const agingKey = (days: number) => (days <= 0 ? 'current' : days <= 30 ? 'd1_30' : days <= 60 ? 'd31_60' : days <= 90 ? 'd61_90' : 'd90p');

export type Res<T> = { ok: true; value: T } | { ok: false; error: string };
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const money = (v: unknown): number | null => { const n = typeof v === 'string' ? Number(v.replace(/[.,\s]/g, '')) : v; return typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= MAX_AMOUNT ? n : null; };

/** Kế hoạch thu: 1–12 đợt, mỗi đợt có tên, số tiền nguyên > 0 và ngày đến hạn hợp lệ; tổng PHẢI bằng giá trị hợp đồng. */
export function parsePlan(raw: unknown, contractValue: number): Res<PlanItem[]> {
  const list = (raw as { items?: unknown })?.items;
  if (!Array.isArray(list) || list.length < 1) return { ok: false, error: 'Cần ít nhất 1 đợt thu.' };
  if (list.length > MAX_ITEMS) return { ok: false, error: `Tối đa ${MAX_ITEMS} đợt thu.` };
  const out: PlanItem[] = []; let sum = 0;
  for (let i = 0; i < list.length; i++) {
    const it = list[i] as { label?: unknown; amount?: unknown; dueDate?: unknown } | null, label = str(it?.label, 120), amount = money(it?.amount);
    if (!label) return { ok: false, error: `Vui lòng nhập tên Đợt ${i + 1}.` };
    if (amount === null) return { ok: false, error: `Số tiền Đợt ${i + 1} phải là số nguyên lớn hơn 0.` };
    if (!isDate(it?.dueDate)) return { ok: false, error: `Vui lòng chọn ngày đến hạn hợp lệ cho Đợt ${i + 1}.` };
    sum += amount; out.push({ label, amount, dueDate: it!.dueDate as string });
  }
  if (sum !== contractValue) return { ok: false, error: `Tổng các đợt (${sum.toLocaleString('vi-VN')} ₫) phải bằng giá trị hợp đồng (${contractValue.toLocaleString('vi-VN')} ₫).` };
  return { ok: true, value: out };
}
export interface PaymentInput { amount: number; paidDate: string; method: PayMethod; reference: string; note: string }
/** Ghi nhận thu: số tiền nguyên > 0 và KHÔNG vượt phần còn nợ của đợt; ngày thu hợp lệ, không ở tương lai, không quá 5 năm trước. */
export function parsePayment(raw: unknown, remaining: number, today: string): Res<PaymentInput> {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, amount = money(b.amount);
  if (amount === null) return { ok: false, error: 'Số tiền thu phải là số nguyên lớn hơn 0.' };
  if (amount > remaining) return { ok: false, error: `Số tiền thu vượt quá phần còn phải thu (${remaining.toLocaleString('vi-VN')} ₫).` };
  if (!isDate(b.paidDate)) return { ok: false, error: 'Ngày thu không hợp lệ.' };
  if (b.paidDate > today) return { ok: false, error: 'Ngày thu không được ở tương lai.' };
  if (b.paidDate < addDaysStr(today, -365 * 5)) return { ok: false, error: 'Ngày thu quá xa trong quá khứ.' };
  if (b.method !== undefined && b.method !== 'transfer' && b.method !== 'cash' && b.method !== 'other') return { ok: false, error: 'Phương thức thanh toán không hợp lệ.' };
  const method: PayMethod = b.method === 'cash' || b.method === 'other' ? b.method : 'transfer';
  return { ok: true, value: { amount, paidDate: b.paidDate, method, reference: str(b.reference, 120), note: str(b.note, 500) } };
}
export function parseDueDate(raw: unknown): Res<string> { const d = (raw as { dueDate?: unknown })?.dueDate; return isDate(d) ? { ok: true, value: d } : { ok: false, error: 'Ngày đến hạn không hợp lệ.' }; }
export function parseVoid(raw: unknown): Res<string> { const r = str((raw as { reason?: unknown })?.reason, 300); return r.length >= 3 ? { ok: true, value: r } : { ok: false, error: 'Vui lòng nhập lý do hủy (tối thiểu 3 ký tự).' }; }

/** Gợi ý kế hoạch thu từ lịch đợt trong hợp đồng: số tiền theo %, hạn đợt đầu = ngày ký, các đợt sau để kế toán nhập. */
export function suggestPlan(rows: { index: number; amount: number; condition: string }[], signedDate: string | null): { label: string; amount: number; dueDate: string }[] {
  if (rows.length === 1) return [{ label: `Thanh toán 100% (${rows[0].condition})`.slice(0, 120), amount: rows[0].amount, dueDate: signedDate ?? '' }];
  return rows.map((r, i) => ({ label: `Đợt ${r.index}: ${r.condition}`.slice(0, 120), amount: r.amount, dueDate: i === 0 ? (signedDate ?? '') : '' }));
}
