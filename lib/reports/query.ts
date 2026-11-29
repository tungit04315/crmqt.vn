// Tham số truy vấn báo cáo + phạm vi dữ liệu cho khách hàng/Lead. Hàm thuần (không Firebase) để kiểm thử được.
import { PERIOD_KEYS, isDate, previousRange, resolveRange, type PeriodKey, type Range } from './period';

export interface ReportQuery { period: PeriodKey; from?: string; to?: string; ownerUid?: string; departmentId?: string; customerId?: string; tag?: string }
const ID = /^[A-Za-z0-9_-]{1,128}$/;
export function parseQuery(sp: URLSearchParams, nowMs: number): { ok: true; q: ReportQuery; range: Range; prev: Range } | { ok: false; error: string } {
  const p = sp.get('period') ?? 'thisMonth';
  if (!(PERIOD_KEYS as string[]).includes(p)) return { ok: false, error: 'Kỳ báo cáo không hợp lệ.' };
  const period = p as PeriodKey, from = sp.get('from') ?? undefined, to = sp.get('to') ?? undefined;
  if (period === 'custom' && !(isDate(from) && isDate(to))) return { ok: false, error: 'Khoảng thời gian tùy chọn không hợp lệ.' };
  const range = resolveRange(period, nowMs, { from, to }); if ('error' in range) return { ok: false, error: range.error };
  const ownerUid = sp.get('ownerUid') || undefined, departmentId = sp.get('departmentId') || undefined, customerId = sp.get('customerId') || undefined, tag = (sp.get('tag') ?? '').slice(0, 300) || undefined;
  if (ownerUid && !ID.test(ownerUid)) return { ok: false, error: 'Nhân viên không hợp lệ.' };
  if (customerId && !ID.test(customerId)) return { ok: false, error: 'Khách hàng không hợp lệ.' };
  if (departmentId && !ID.test(departmentId)) return { ok: false, error: 'Phòng ban không hợp lệ.' };
  return { ok: true, q: { period, from, to, ownerUid, departmentId, customerId, tag }, range, prev: previousRange(period, range) };
}

export type DataScope = { kind: 'company' } | { kind: 'department'; departmentId: string } | { kind: 'own'; uid: string } | { kind: 'none'; reason: string };
/** Phạm vi cho nguồn dữ liệu client-ghi (customers, leads) — các phân hệ khác đã tự kiểm soát phạm vi ở API riêng của chúng.
 *  [GIẢ ĐỊNH] Khách hàng: mọi vai trò đều xem được (khớp Firestore rules hiện tại), nhưng Trưởng phòng/Nhân viên KD chỉ thấy phần thuộc phạm vi; Lead: chỉ nhóm kinh doanh. */
export function crmScope(source: 'customers' | 'leads', a: { uid: string; role: string; departmentId: string | null }): DataScope {
  if (a.role === 'super_admin' || a.role === 'director') return { kind: 'company' };
  if (a.role === 'manager') return a.departmentId ? { kind: 'department', departmentId: a.departmentId } : { kind: 'none', reason: 'Tài khoản chưa được gán phòng ban. Vui lòng liên hệ quản trị viên.' };
  if (a.role === 'sales') return { kind: 'own', uid: a.uid };
  if (source === 'customers') return { kind: 'company' };
  return { kind: 'none', reason: 'Vai trò của bạn chưa được cấp quyền xem báo cáo Lead.' };
}
export const inDataScope = (s: DataScope, o: { ownerUid: string; departmentId: string | null }) =>
  s.kind === 'company' || (s.kind === 'department' && o.departmentId === s.departmentId) || (s.kind === 'own' && o.ownerUid === s.uid);
export function applyFilters<T extends { ownerUid: string; departmentId: string | null; customerId?: string }>(rows: T[], f: { ownerUid?: string; departmentId?: string; customerId?: string }): T[] {
  return rows.filter(r => (!f.ownerUid || r.ownerUid === f.ownerUid) && (!f.departmentId || r.departmentId === f.departmentId) && (!f.customerId || r.customerId === f.customerId));
}
