// Hoa hồng bán hàng — HÀM THUẦN. Doanh thu ghi nhận theo cách kết hợp: x% khi ký hợp đồng, phần còn lại khi khách thanh toán đủ.
import { KINDS, commissionFor, tiersFor, type PayrollSettings, type SvcKind } from './payroll-core';

export interface CContract { id: string; code: string; kind: string | null; value: number; signedDate: string | null; status: string; ownerUid: string }
export interface CPay { contractId: string; amount: number; paidDate: string }
export interface Share { employeeId: string; percent: number }
export interface RevenueEvent { contractId: string; code: string; kind: string | null; part: 'sign' | 'collect'; amount: number }

/** Tháng (YYYY-MM) mà tổng thanh toán (chưa hủy) của hợp đồng đạt đủ giá trị; null nếu chưa đủ. */
export function fullyPaidMonth(value: number, pays: CPay[]): string | null {
  if (value <= 0) return null;
  let sum = 0;
  for (const p of [...pays].sort((a, b) => a.paidDate.localeCompare(b.paidDate))) { sum += p.amount; if (sum >= value) return p.paidDate.slice(0, 7); }
  return null;
}
/** Doanh thu của hợp đồng được ghi nhận trong tháng `month`. Hợp đồng chưa ký / đã hủy không có doanh thu. */
export function eventsFor(c: CContract, pays: CPay[], onSignPercent: number, month: string): RevenueEvent[] {
  if ((c.status !== 'active' && c.status !== 'ended') || !c.signedDate || c.value <= 0) return [];
  const out: RevenueEvent[] = [], signAmt = Math.round(c.value * onSignPercent / 100);
  if (signAmt > 0 && c.signedDate.slice(0, 7) === month) out.push({ contractId: c.id, code: c.code, kind: c.kind, part: 'sign', amount: signAmt });
  const rest = c.value - signAmt;
  if (rest > 0 && fullyPaidMonth(c.value, pays) === month) out.push({ contractId: c.id, code: c.code, kind: c.kind, part: 'collect', amount: rest });
  return out;
}
/** Chia: danh sách chia nếu có, không thì 100% cho người phụ trách. */
export function sharesFor(explicit: Share[] | undefined, ownerEmployeeId: string | null): Share[] {
  if (explicit?.length) return explicit;
  return ownerEmployeeId ? [{ employeeId: ownerEmployeeId, percent: 100 }] : [];
}
export function parseShares(raw: unknown): { ok: true; value: Share[] } | { ok: false; error: string } {
  if (!Array.isArray(raw) || raw.length > 10) return { ok: false, error: 'Danh sách chia hoa hồng không hợp lệ (tối đa 10 người).' };
  const out: Share[] = [];
  for (const s of raw as Record<string, unknown>[]) { const p = Number(s?.percent), id = typeof s?.employeeId === 'string' ? s.employeeId : ''; if (!id || !(p > 0 && p <= 100)) return { ok: false, error: 'Mỗi người cần chọn nhân sự và tỷ lệ chia từ 0 đến 100%.' }; out.push({ employeeId: id, percent: Math.round(p * 100) / 100 }); }
  if (new Set(out.map(s => s.employeeId)).size !== out.length) return { ok: false, error: 'Một người chỉ xuất hiện một lần trong danh sách chia.' };
  if (out.length && Math.abs(out.reduce((a, s) => a + s.percent, 0) - 100) > 0.001) return { ok: false, error: 'Tổng tỷ lệ chia phải đúng 100%.' };
  return { ok: true, value: out };
}
export interface CommissionResult { revenue: number; commission: number; detail: { code: string; kind: string | null; part: 'sign' | 'collect'; revenue: number }[]; groups: { label: string; revenue: number; commission: number }[] }
/** Tính hoa hồng cho từng người từ các khoản doanh thu đã chia. Loại dịch vụ có bảng riêng tính riêng; phần còn lại gộp theo bảng chung. */
export function computeAll(s: PayrollSettings, lines: { employeeId: string; kind: string | null; part: 'sign' | 'collect'; code: string; revenue: number }[]): Map<string, CommissionResult> {
  const by = new Map<string, typeof lines>();
  for (const l of lines) by.set(l.employeeId, [...(by.get(l.employeeId) ?? []), l]);
  const res = new Map<string, CommissionResult>();
  for (const [eid, ls] of by) {
    const own = (k: string | null) => (k && KINDS.includes(k as SvcKind) && s.commission.byKind[k as SvcKind] ? (k as SvcKind) : null), groups = new Map<string, number>();
    for (const l of ls) { const g = own(l.kind) ?? 'common'; groups.set(g, (groups.get(g) ?? 0) + l.revenue); }
    const gr = [...groups].map(([g, revenue]) => ({ label: g === 'common' ? 'Bảng chung' : `Bảng riêng ${g}`, revenue, commission: commissionFor(revenue, g === 'common' ? s.commission.tiers : tiersFor(s, g), s.commission.method) }));
    res.set(eid, { revenue: ls.reduce((a, l) => a + l.revenue, 0), commission: gr.reduce((a, g) => a + g.commission, 0), groups: gr, detail: ls.map(l => ({ code: l.code, kind: l.kind, part: l.part, revenue: l.revenue })) });
  }
  return res;
}
