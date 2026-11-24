// Lịch thanh toán nhiều đợt của hợp đồng SEO. Hàm thuần, dùng chung cho form, kiểm tra dữ liệu và dựng PDF.
// Quy ước: đợt CUỐI luôn là phần còn lại (100% − tổng các đợt trước) nên tổng luôn đúng 100%, không lệch đồng nào.
import type { ContractKind, PaymentInstallment, SeoContent } from './types';

export const MAX_INSTALLMENTS = 10;
export const COND_FIRST = 'ngay sau khi ký Hợp đồng';
export const COND_LAST = 'sau khi nghiệm thu toàn bộ hoặc theo chu kỳ tháng/quý';
export const COND_WEB_LAST = 'sau khi nghiệm thu dịch vụ';
export const COND_TICK = 'ngay sau khi Hợp đồng có hiệu lực';
/** Thời điểm mặc định của đợt cuối khi thêm đợt mới, theo loại hợp đồng. */
export const lastCondOf = (k: ContractKind) => (k === 'web' ? COND_WEB_LAST : k === 'tick' ? COND_LAST : COND_LAST);
export const condMiddle = (n: number) => `sau khi bàn giao giai đoạn ${n}`;

export interface ScheduleRow { index: number; percent: number; amount: number; condition: string }

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Lấy danh sách đợt từ nội dung hợp đồng. Hợp đồng cũ (3 đợt cố định dot1/dot2/dot3) được quy đổi để vẫn hiển thị đúng như trước. */
export function seoInstallments(c: Pick<SeoContent, 'installments' | 'dot1Percent' | 'dot2Percent' | 'dot2Milestone'>): PaymentInstallment[] {
  if (Array.isArray(c.installments) && c.installments.length) return c.installments;
  const p1 = Number(c.dot1Percent) || 0, p2 = Number(c.dot2Percent) || 0;
  return [
    { percent: p1, condition: COND_FIRST },
    { percent: p2, condition: `sau khi bàn giao ${c.dot2Milestone ?? 'giai đoạn 1'}` },
    { percent: round2(Math.max(0, 100 - p1 - p2)), condition: COND_LAST },
  ];
}

/** Web: hợp đồng cũ luôn 2 đợt 50/50. */
export const webInstallments = (c: { installments?: PaymentInstallment[] }): PaymentInstallment[] =>
  Array.isArray(c.installments) && c.installments.length ? c.installments : [{ percent: 50, condition: COND_FIRST }, { percent: 50, condition: COND_WEB_LAST }];
/** Tích xanh: hợp đồng cũ luôn thanh toán 100% một lần. */
export const tickInstallments = (c: { installments?: PaymentInstallment[] }): PaymentInstallment[] =>
  Array.isArray(c.installments) && c.installments.length ? c.installments : [{ percent: 100, condition: COND_TICK }];
/** Lịch mặc định khi tạo hợp đồng mới. */
export const defaultInstallments = (k: ContractKind): PaymentInstallment[] => (k === 'web' ? webInstallments({}) : k === 'tick' ? tickInstallments({}) : [{ percent: 100, condition: COND_FIRST }]);

/** Các dòng chữ ghi vào hợp đồng: 1 đợt → "Thanh toán 100% …"; nhiều đợt → "Đợt n: …". */
export function paymentLines(rows: readonly ScheduleRow[], fmt: (n: number) => string): string[] {
  if (rows.length === 1) return [`Thanh toán 100% giá trị Hợp đồng ${rows[0].condition} (${fmt(rows[0].amount)} VNĐ).`];
  return rows.map((r, i) => `Đợt ${r.index}: ${r.percent}% ${r.condition} (${fmt(r.amount)} VNĐ)${i === rows.length - 1 ? '.' : ';'}`);
}

/** Tính số tiền từng đợt; đợt cuối = giá trị − tổng các đợt trước, phần trăm đợt cuối = phần còn lại. */
export function seoSchedule(value: number, list: readonly PaymentInstallment[]): ScheduleRow[] {
  let usedPct = 0, usedAmt = 0;
  return list.map((it, i) => {
    const last = i === list.length - 1;
    const percent = last ? round2(Math.max(0, 100 - usedPct)) : it.percent;
    const amount = last ? value - usedAmt : Math.round((value * percent) / 100);
    usedPct += percent; usedAmt += amount;
    return { index: i + 1, percent, amount, condition: it.condition };
  });
}

/** Kiểm tra danh sách đợt do người dùng nhập (percent có thể là chuỗi). Trả về danh sách đã chuẩn hoá hoặc thông báo lỗi. */
export function parseInstallments(raw: unknown): { ok: true; value: PaymentInstallment[] } | { ok: false; error: string } {
  if (!Array.isArray(raw) || raw.length < 1) return { ok: false, error: 'Cần ít nhất 1 đợt thanh toán.' };
  if (raw.length > MAX_INSTALLMENTS) return { ok: false, error: `Tối đa ${MAX_INSTALLMENTS} đợt thanh toán.` };
  const out: PaymentInstallment[] = []; let sum = 0;
  for (let i = 0; i < raw.length; i++) {
    const r = raw[i] as { percent?: unknown; condition?: unknown } | null, last = i === raw.length - 1;
    const condition = typeof r?.condition === 'string' ? r.condition.trim().slice(0, 300) : '';
    if (!condition) return { ok: false, error: `Vui lòng nhập thời điểm thanh toán của ${raw.length === 1 ? 'khoản thanh toán' : `Đợt ${i + 1}`}.` };
    if (last) { // đợt cuối = phần còn lại
      if (raw.length > 1 && 100 - sum <= 0.0001) return { ok: false, error: `Tổng % các đợt trước phải nhỏ hơn 100% để Đợt ${i + 1} còn phần thanh toán.` };
      out.push({ percent: round2(100 - sum), condition }); break;
    }
    const p = typeof r?.percent === 'string' ? Number(r.percent.replace(',', '.')) : r?.percent;
    if (typeof p !== 'number' || !Number.isFinite(p) || p <= 0 || p >= 100) return { ok: false, error: `Tỷ lệ % của Đợt ${i + 1} phải lớn hơn 0 và nhỏ hơn 100.` };
    sum += p; out.push({ percent: round2(p), condition });
  }
  return { ok: true, value: out };
}
