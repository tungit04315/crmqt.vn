// Bộ tổng hợp báo cáo — HÀM THUẦN: nhận bản ghi đã chuẩn hóa + kỳ, trả về thẻ/biểu đồ/bảng. Mọi chỉ số được định nghĩa MỘT lần ở đây;
// màn hình chỉ hiển thị, không tự tính lại. Phân quyền/lọc phạm vi thực hiện ở lib/server/reports.ts TRƯỚC khi gọi các hàm này.
import { buckets, dateOf, growthPct, inRange, type Range } from './period';
import { AGING, R_STATUS_LABEL, METHOD_LABEL, agingKey, overdueDays, receivableStatus, remainingOf } from '../receivable-core';
import type { Card, Chart, ChartPoint, Column, Fmt, ReportResult, TRow } from './types';

export interface Ctx { range: Range; prev: Range; nowMs: number }
interface Person { ownerUid: string; ownerName: string }

// ---- Dạng bản ghi đầu vào (đã chuẩn hóa từ DTO/Firestore) ----
export interface CustomerIn extends Person { id: string; code: string; name: string; groupName: string; source: string; industry: string; status: string; isVip: boolean; createdAt: string | null }
export interface LeadIn extends Person { id: string; code: string; name: string; source: string; status: string; statusLabel: string; createdAt: string | null }
export interface OppIn extends Person { id: string; code: string; title: string; customerName: string; value: number; probability: number; stageName: string; status: 'open' | 'won' | 'lost'; lostReason: string; createdAt: string | null; closedAt: string | null }
export interface QuoteIn extends Person { id: string; code: string; title: string; customerName: string; status: string; statusLabel: string; grandTotal: number; issueDate: string | null }
export interface ContractIn extends Person { id: string; code: string; title: string; customerName: string; typeLabel: string; status: string; effectiveStatus: string; statusLabel: string; value: number; signedDate: string | null; endDate: string | null; createdAt: string | null }
export interface TaskIn extends Person { id: string; code: string; title: string; customerName: string; status: string; statusGroup: string; deadlineAt: string | null; completedAt: string | null; overdue: boolean; createdAt: string | null }
export interface DebtIn extends Person { kind: 'debt'; id: string; contractId: string; contractCode: string; customerName: string; label: string; amount: number; paidAmount: number; dueDate: string | null }
export interface PayIn extends Person { kind: 'pay'; id: string; customerName: string; amount: number; paidDate: string; method: string }
export type RecvIn = DebtIn | PayIn;
export interface TicketIn { id: string; code: string; title: string; status: string; statusLabel: string; priorityLabel: string; customerName: string; assigneeName: string; receivedAt: string | null; firstRespondedAt: string | null; resolvedAt: string | null; resolveDueAt: string | null }

// ---- Tiện ích ----
const sum = (a: number[]) => a.reduce((s, x) => s + x, 0);
const avg = (a: number[]) => (a.length ? Math.round((sum(a) / a.length) * 10) / 10 : null);
const pct = (n: number, d: number) => (d === 0 ? null : Math.round((n / d) * 1000) / 10);
const D = (iso: string | null) => dateOf(iso);
const inR = (iso: string | null, r: Range) => inRange(D(iso), r);
const top = <T,>(rows: T[], key: (r: T) => string, val: (r: T) => number, n = 8, tag?: (k: string) => string, val2?: (r: T) => number): ChartPoint[] => {
  const m = new Map<string, [number, number]>();
  for (const r of rows) { const k = key(r) || 'Chưa xác định', c = m.get(k) ?? [0, 0]; c[0] += val(r); c[1] += val2 ? val2(r) : 0; m.set(k, c); }
  return [...m.entries()].sort((a, b) => b[1][0] - a[1][0]).slice(0, n).map(([name, [value, value2]]) => ({ name, value, ...(val2 ? { value2 } : {}), ...(tag ? { tag: tag(name) } : {}) }));
};
const series = (rows: { d: string | null; v: number; v2?: number }[], r: Range): ChartPoint[] => {
  const b = buckets(r), m = new Map(b.labels.map(l => [l, [0, 0] as [number, number]]));
  for (const x of rows) { if (!x.d || x.d < r.from || x.d > r.to) continue; const c = m.get(b.of(x.d)); if (c) { c[0] += x.v; c[1] += x.v2 ?? 0; } }
  return b.labels.map(l => ({ name: l, value: m.get(l)![0], value2: m.get(l)![1], tag: `bucket:${l}` }));
};
const card = (key: string, label: string, value: number | null, format: Fmt, basis: Card['basis'], def: string, extra: Partial<Card> = {}): Card => ({ key, label, value, format, basis, def, ...extra });
const withPrev = (c: Card, prev: number | null): Card => ({ ...c, prev, growth: c.value === null || prev === null ? null : growthPct(c.value, prev) });
const col = (key: string, label: string, format: Fmt = 'text'): Column => ({ key, label, format });
const finish = (key: string, title: string, description: string, c: Ctx, cards: Card[], charts: Chart[], columns: Column[], rows: TRow[], notes: string[] = []): ReportResult =>
  ({ key, title, description, range: c.range, prev: c.prev, cards, charts, columns, rows, partial: false, notes, generatedAt: new Date(c.nowMs).toISOString() });
const bucketTag = (c: Ctx, dateIso: string | null): string[] => { const d = D(dateIso); return d && inRange(d, c.range) ? [`bucket:${buckets(c.range).of(d)}`] : []; };

// ================= KHÁCH HÀNG =================
export function buildCustomers(rows: CustomerIn[], c: Ctx): ReportResult {
  const inP = rows.filter(r => inR(r.createdAt, c.range)), prevN = rows.filter(r => inR(r.createdAt, c.prev)).length;
  const cards = [
    card('total', 'Tổng khách hàng', rows.length, 'int', 'snapshot', 'Số khách hàng chưa bị xóa trong phạm vi quyền của bạn. Nguồn: customers.', { tag: '' }),
    withPrev(card('new', 'Khách hàng mới', inP.length, 'int', 'period', 'Số khách hàng có Ngày tạo nằm trong kỳ. So với kỳ liền trước. Nguồn: customers.createdAt.', { tag: 'period' }), prevN),
    card('active', 'Đang hoạt động', rows.filter(r => r.status === 'active').length, 'int', 'snapshot', 'Khách hàng ở trạng thái Đang hoạt động. Nguồn: customers.status.', { tag: 'status:active' }),
    card('vip', 'Khách hàng VIP', rows.filter(r => r.isVip).length, 'int', 'snapshot', 'Khách hàng được đánh dấu VIP. Nguồn: customers.isVip.', { tag: 'vip' }),
  ];
  const charts: Chart[] = [
    { key: 'trend', title: 'Khách hàng mới theo thời gian', kind: 'area', unit: 'int', data: series(rows.map(r => ({ d: D(r.createdAt), v: 1 })), c.range) },
    { key: 'source', title: 'Cơ cấu theo nguồn', kind: 'donut', unit: 'int', data: top(rows, r => r.source, () => 1, 8, k => `src:${k}`) },
    { key: 'industry', title: 'Theo ngành nghề', kind: 'hbar', unit: 'int', data: top(rows, r => r.industry, () => 1, 8, k => `ind:${k}`) },
    { key: 'group', title: 'Theo nhóm khách hàng', kind: 'hbar', unit: 'int', data: top(rows, r => r.groupName, () => 1, 8, k => `grp:${k}`) },
    { key: 'owner', title: 'Theo nhân viên phụ trách', kind: 'hbar', unit: 'int', data: top(rows, r => r.ownerName, () => 1, 8, k => `own:${k}`) },
  ];
  const t: TRow[] = rows.map(r => ({ cells: { code: r.code, name: r.name, group: r.groupName, source: r.source, industry: r.industry, owner: r.ownerName, status: r.status === 'active' ? 'Đang hoạt động' : 'Tạm ngưng', createdAt: D(r.createdAt) }, href: `/customers/${r.id}`,
    tags: [...(inR(r.createdAt, c.range) ? ['period'] : []), `status:${r.status}`, ...(r.isVip ? ['vip'] : []), `src:${r.source || 'Chưa xác định'}`, `ind:${r.industry || 'Chưa xác định'}`, `grp:${r.groupName || 'Chưa xác định'}`, `own:${r.ownerName || 'Chưa xác định'}`, ...bucketTag(c, r.createdAt)] }));
  return finish('customers', 'Báo cáo khách hàng', 'Quy mô, cơ cấu và tăng trưởng khách hàng.', c, cards, charts,
    [col('code', 'Mã'), col('name', 'Khách hàng'), col('group', 'Nhóm'), col('source', 'Nguồn'), col('industry', 'Ngành nghề'), col('owner', 'Phụ trách'), col('status', 'Trạng thái'), col('createdAt', 'Ngày tạo', 'date')], t,
    ['Khách hàng chưa lưu phòng ban/chi nhánh; bộ lọc phòng ban dựa trên phòng ban hiện tại của người phụ trách.']);
}

// ================= LEAD =================
export function buildLeads(rows: LeadIn[], c: Ctx): ReportResult {
  const inP = rows.filter(r => inR(r.createdAt, c.range)), prevN = rows.filter(r => inR(r.createdAt, c.prev)).length;
  const n = (f: (r: LeadIn) => boolean) => inP.filter(f).length, conv = n(r => r.status === 'converted');
  const cards = [
    withPrev(card('received', 'Lead tiếp nhận', inP.length, 'int', 'period', 'Số Lead có Ngày tạo trong kỳ. Nguồn: leads.createdAt.', { tag: 'period' }), prevN),
    card('new', 'Lead mới', n(r => r.status === 'new'), 'int', 'period', 'Lead tiếp nhận trong kỳ hiện còn trạng thái Mới.', { tag: 'period+status:new' }),
    card('working', 'Đang xử lý', n(r => r.status === 'contacting' || r.status === 'qualified'), 'int', 'period', 'Lead tiếp nhận trong kỳ ở trạng thái Đang liên hệ hoặc Đã xác minh.', { tag: 'period+working' }),
    card('converted', 'Đã chuyển đổi', conv, 'int', 'period', 'Lead tiếp nhận trong kỳ đã chuyển thành khách hàng.', { tag: 'period+status:converted' }),
    card('lost', 'Thất bại', n(r => r.status === 'lost'), 'int', 'period', 'Lead tiếp nhận trong kỳ ở trạng thái Thất bại.', { tag: 'period+status:lost' }),
    card('rate', 'Tỷ lệ chuyển đổi', pct(conv, inP.length), 'pct', 'period', 'Đã chuyển đổi ÷ Lead tiếp nhận trong kỳ. Nguồn: leads.status.'),
  ];
  const charts: Chart[] = [
    { key: 'trend', title: 'Lead tiếp nhận theo thời gian', kind: 'area', unit: 'int', seriesNames: ['Tiếp nhận', 'Đã chuyển đổi'], data: series(rows.map(r => ({ d: D(r.createdAt), v: 1, v2: r.status === 'converted' ? 1 : 0 })), c.range) },
    { key: 'source', title: 'Hiệu quả theo nguồn (tiếp nhận / chuyển đổi)', kind: 'hbar', unit: 'int', seriesNames: ['Tiếp nhận', 'Chuyển đổi'], data: top(inP, r => r.source, () => 1, 8, k => `period+src:${k}`, r => (r.status === 'converted' ? 1 : 0)) },
    { key: 'owner', title: 'Theo nhân viên', kind: 'hbar', unit: 'int', data: top(inP, r => r.ownerName, () => 1, 8, k => `period+own:${k}`) },
    { key: 'status', title: 'Cơ cấu trạng thái', kind: 'donut', unit: 'int', data: top(inP, r => r.statusLabel, () => 1, 8, k => `period+lbl:${k}`) },
  ];
  const t: TRow[] = rows.map(r => ({ cells: { code: r.code, name: r.name, source: r.source, status: r.statusLabel, owner: r.ownerName, createdAt: D(r.createdAt) }, href: `/leads/${r.id}`,
    tags: [...(inR(r.createdAt, c.range) ? ['period'] : []), `status:${r.status}`, ...(r.status === 'contacting' || r.status === 'qualified' ? ['working'] : []), `src:${r.source || 'Chưa xác định'}`, `own:${r.ownerName || 'Chưa xác định'}`, `lbl:${r.statusLabel}`, ...bucketTag(c, r.createdAt)] }));
  return finish('leads', 'Báo cáo Lead & nguồn khách hàng', 'Lead tiếp nhận, chuyển đổi và hiệu quả từng nguồn.', c, cards, charts,
    [col('code', 'Mã'), col('name', 'Lead'), col('source', 'Nguồn'), col('status', 'Trạng thái'), col('owner', 'Phụ trách'), col('createdAt', 'Ngày tạo', 'date')], t,
    ['Chưa có dữ liệu “thời gian xử lý Lead” và “Lead → Cơ hội” (Lead chưa liên kết với Cơ hội), nên các chỉ số này chưa được tính.']);
}

// ================= CƠ HỘI / PIPELINE =================
export function buildOpportunities(rows: OppIn[], c: Ctx): ReportResult {
  const open = rows.filter(r => r.status === 'open'), won = rows.filter(r => r.status === 'won' && inR(r.closedAt, c.range)), lost = rows.filter(r => r.status === 'lost' && inR(r.closedAt, c.range));
  const wonP = rows.filter(r => r.status === 'won' && inR(r.closedAt, c.prev)), lostP = rows.filter(r => r.status === 'lost' && inR(r.closedAt, c.prev));
  const days = (r: OppIn) => { const a = D(r.createdAt), b = D(r.closedAt); return a && b ? Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000)) : null; };
  const cards = [
    card('total', 'Tổng cơ hội', rows.length, 'int', 'snapshot', 'Số cơ hội chưa bị xóa trong phạm vi quyền. Nguồn: opportunities.', { tag: '' }),
    card('open', 'Đang mở', open.length, 'int', 'snapshot', 'Cơ hội ở trạng thái Đang mở.', { tag: 'open' }),
    card('openValue', 'Giá trị cơ hội đang mở', sum(open.map(r => r.value)), 'vnd', 'snapshot', 'Tổng giá trị cơ hội đang mở — GIÁ TRỊ TIỀM NĂNG, không phải doanh số.', { tag: 'open' }),
    card('forecast', 'Dự báo theo xác suất', Math.round(sum(open.map(r => (r.value * r.probability) / 100))), 'vnd', 'snapshot', 'Σ (giá trị × xác suất %) của cơ hội đang mở. Là DỰ BÁO, không phải số thực tế.', { tag: 'open' }),
    withPrev(card('won', 'Thắng trong kỳ', won.length, 'int', 'period', 'Cơ hội chuyển sang Thắng có Ngày đóng trong kỳ. Nguồn: opportunities.closedAt.', { tag: 'won+closedP' }), wonP.length),
    withPrev(card('wonValue', 'Giá trị thắng trong kỳ', sum(won.map(r => r.value)), 'vnd', 'period', 'Tổng giá trị cơ hội Thắng trong kỳ (giá trị cơ hội, KHÔNG phải doanh số ký mới — xem báo cáo Doanh số).', { tag: 'won+closedP' }), sum(wonP.map(r => r.value))),
    withPrev(card('lost', 'Thất bại trong kỳ', lost.length, 'int', 'period', 'Cơ hội chuyển sang Thất bại có Ngày đóng trong kỳ.', { tag: 'lost+closedP' }), lostP.length),
    card('rate', 'Tỷ lệ thắng', pct(won.length, won.length + lost.length), 'pct', 'period', 'Thắng ÷ (Thắng + Thất bại) trong kỳ.'),
    card('avgDays', 'Thời gian xử lý TB', avg([...won, ...lost].map(days).filter((x): x is number => x !== null)), 'days', 'period', 'Trung bình số ngày từ Ngày tạo đến Ngày đóng của cơ hội đã đóng trong kỳ.'),
  ];
  const charts: Chart[] = [
    { key: 'stage', title: 'Pipeline theo giai đoạn (giá trị đang mở)', kind: 'hbar', unit: 'vnd', data: top(open, r => r.stageName, r => r.value, 10, k => `open+stg:${k}`) },
    { key: 'owner', title: 'Giá trị cơ hội đang mở theo nhân viên', kind: 'hbar', unit: 'vnd', data: top(open, r => r.ownerName, r => r.value, 8, k => `open+own:${k}`) },
    { key: 'wl', title: 'Thắng / thất bại theo thời gian', kind: 'bar', unit: 'int', seriesNames: ['Thắng', 'Thất bại'], data: series([...rows.filter(r => r.status !== 'open').map(r => ({ d: D(r.closedAt), v: r.status === 'won' ? 1 : 0, v2: r.status === 'lost' ? 1 : 0 }))], c.range) },
    { key: 'reason', title: 'Lý do thất bại (trong kỳ)', kind: 'donut', unit: 'int', data: top(lost, r => r.lostReason, () => 1, 8, k => `lost+closedP+rsn:${k}`) },
  ];
  const lab = (s: OppIn['status']) => (s === 'open' ? 'Đang mở' : s === 'won' ? 'Thắng' : 'Thất bại');
  const t: TRow[] = rows.map(r => ({ cells: { code: r.code, title: r.title, customer: r.customerName, value: r.value, prob: r.probability, stage: r.stageName, status: lab(r.status), owner: r.ownerName, closedAt: D(r.closedAt) }, href: `/opportunities/${r.id}`,
    tags: [r.status, `stg:${r.stageName}`, `own:${r.ownerName || 'Chưa xác định'}`, `rsn:${r.lostReason || 'Chưa xác định'}`, ...(r.status !== 'open' && inR(r.closedAt, c.range) ? ['closedP', ...bucketTag(c, r.closedAt)] : [])] }));
  return finish('opportunities', 'Báo cáo cơ hội & Pipeline', 'Pipeline hiện tại, kết quả thắng/thất bại và dự báo theo xác suất.', c, cards, charts,
    [col('code', 'Mã'), col('title', 'Cơ hội'), col('customer', 'Khách hàng'), col('value', 'Giá trị', 'vnd'), col('prob', 'Xác suất %', 'int'), col('stage', 'Giai đoạn'), col('status', 'Trạng thái'), col('owner', 'Phụ trách'), col('closedAt', 'Ngày đóng', 'date')], t,
    ['Giá trị cơ hội là giá trị tiềm năng; không dùng thay cho doanh số ký mới.', 'Cơ hội chưa gắn dịch vụ nên chưa có biểu đồ “cơ hội theo dịch vụ”.']);
}

// ================= BÁO GIÁ =================
export function buildQuotations(rows: QuoteIn[], c: Ctx): ReportResult {
  const p = rows.filter(r => inR(r.issueDate, c.range)), pp = rows.filter(r => inR(r.issueDate, c.prev)), n = (s: string) => p.filter(r => r.status === s).length;
  const acc = n('accepted'), decided = acc + n('rejected') + n('expired');
  const cards = [
    withPrev(card('total', 'Số báo giá', p.length, 'int', 'period', 'Báo giá có Ngày lập trong kỳ. Nguồn: quotations.issueDate.', { tag: 'period' }), pp.length),
    withPrev(card('value', 'Tổng giá trị báo giá', sum(p.map(r => r.grandTotal)), 'vnd', 'period', 'Σ tổng tiền báo giá lập trong kỳ (không tính báo giá đã hủy).', { tag: 'period' }), sum(pp.map(r => r.grandTotal))),
    card('draft', 'Bản nháp', n('draft'), 'int', 'period', 'Báo giá lập trong kỳ còn ở trạng thái nháp (chưa gửi / chờ duyệt).', { tag: 'period+st:draft' }),
    card('sent', 'Đã gửi khách', n('sent'), 'int', 'period', 'Báo giá đã gửi, còn hiệu lực, chưa có phản hồi.', { tag: 'period+st:sent' }),
    card('accepted', 'Khách chấp nhận', acc, 'int', 'period', 'Báo giá ở trạng thái Khách chấp nhận.', { tag: 'period+st:accepted' }),
    card('rejected', 'Khách từ chối', n('rejected'), 'int', 'period', 'Báo giá ở trạng thái Khách từ chối.', { tag: 'period+st:rejected' }),
    card('rate', 'Tỷ lệ chấp nhận', pct(acc, decided), 'pct', 'period', 'Chấp nhận ÷ (Chấp nhận + Từ chối + Hết hạn) — chỉ tính báo giá đã có kết quả.'),
    card('avg', 'Giá trị TB / báo giá', p.length ? Math.round(sum(p.map(r => r.grandTotal)) / p.length) : null, 'vnd', 'period', 'Tổng giá trị ÷ số báo giá trong kỳ.'),
  ];
  const charts: Chart[] = [
    { key: 'trend', title: 'Giá trị báo giá theo thời gian', kind: 'bar', unit: 'vnd', seriesNames: ['Lập', 'Được chấp nhận'], data: series(rows.filter(r => r.status !== 'cancelled').map(r => ({ d: D(r.issueDate), v: r.grandTotal, v2: r.status === 'accepted' ? r.grandTotal : 0 })), c.range) },
    { key: 'status', title: 'Cơ cấu trạng thái', kind: 'donut', unit: 'int', data: top(p, r => r.statusLabel, () => 1, 8, k => `period+lbl:${k}`) },
    { key: 'owner', title: 'Giá trị báo giá được chấp nhận theo nhân viên', kind: 'hbar', unit: 'vnd', data: top(p.filter(r => r.status === 'accepted'), r => r.ownerName, r => r.grandTotal, 8, k => `period+st:accepted+own:${k}`) },
  ];
  const t: TRow[] = rows.map(r => ({ cells: { code: r.code, title: r.title, customer: r.customerName, total: r.grandTotal, status: r.statusLabel, owner: r.ownerName, issueDate: D(r.issueDate) }, href: `/quotations/${r.id}`,
    tags: [...(inR(r.issueDate, c.range) ? ['period'] : []), `st:${r.status}`, `lbl:${r.statusLabel}`, `own:${r.ownerName || 'Chưa xác định'}`, ...bucketTag(c, r.issueDate)] }));
  return finish('quotations', 'Báo cáo báo giá', 'Số lượng, giá trị và tỷ lệ chấp nhận báo giá.', c, cards, charts,
    [col('code', 'Mã'), col('title', 'Báo giá'), col('customer', 'Khách hàng'), col('total', 'Tổng tiền', 'vnd'), col('status', 'Trạng thái'), col('owner', 'Phụ trách'), col('issueDate', 'Ngày lập', 'date')], t,
    ['Hệ thống chưa có module Đơn hàng nên chưa có chỉ số đơn hàng và tỷ lệ báo giá → đơn hàng.']);
}

// ================= HỢP ĐỒNG & DOANH SỐ =================
/** Hợp đồng được tính là "ký mới" khi đã ký (trạng thái Đang hiệu lực hoặc Đã kết thúc) và Ngày ký nằm trong kỳ. Hợp đồng hủy/dự thảo/chờ duyệt/chờ ký không tính. */
export const isSigned = (r: ContractIn) => (r.status === 'active' || r.status === 'ended') && !!r.signedDate;
const cTags = (r: ContractIn, c: Ctx): string[] => [`st:${r.effectiveStatus}`, `lbl:${r.statusLabel}`, ...(r.effectiveStatus === 'expiring' ? ['st:active'] : []), ...(r.effectiveStatus === 'expired' ? ['st:ended'] : []), `typ:${r.typeLabel}`, `own:${r.ownerName || 'Chưa xác định'}`, `cus:${r.customerName}`,
  ...(isSigned(r) && inR(r.signedDate, c.range) ? ['signedP', ...bucketTag(c, r.signedDate)] : [])];
const cCols = [col('code', 'Mã'), col('title', 'Hợp đồng'), col('customer', 'Khách hàng'), col('type', 'Loại'), col('value', 'Giá trị', 'vnd'), col('status', 'Trạng thái'), col('owner', 'Phụ trách'), col('signedDate', 'Ngày ký', 'date'), col('endDate', 'Ngày kết thúc', 'date')];
const cRow = (r: ContractIn, c: Ctx): TRow => ({ cells: { code: r.code, title: r.title, customer: r.customerName, type: r.typeLabel, value: r.value, status: r.statusLabel, owner: r.ownerName, signedDate: D(r.signedDate), endDate: D(r.endDate) }, href: `/contracts/${r.id}`, tags: cTags(r, c) });
const NO_REV = 'Chưa có dữ liệu Doanh thu ghi nhận (chính sách kế toán). Tiền đã thu và công nợ lấy từ module Thu tiền & Công nợ — xem “Báo cáo thanh toán & công nợ”; chỉ gồm các hợp đồng đã được kế toán lập kế hoạch thu.';

export function buildContracts(rows: ContractIn[], c: Ctx): ReportResult {
  const live = rows.filter(r => r.status !== 'cancelled'), signed = live.filter(r => isSigned(r) && inR(r.signedDate, c.range)), signedP = live.filter(r => isSigned(r) && inR(r.signedDate, c.prev));
  const n = (...s: string[]) => rows.filter(r => s.includes(r.effectiveStatus)).length;
  const cards = [
    card('total', 'Tổng hợp đồng', live.length, 'int', 'snapshot', 'Số hợp đồng không tính đã hủy. Nguồn: contracts.', { tag: '' }),
    card('value', 'Tổng giá trị hợp đồng', sum(live.map(r => r.value)), 'vnd', 'snapshot', 'Σ giá trị hợp đồng không tính đã hủy (gồm cả dự thảo/chờ ký — không phải doanh số).', { tag: '' }),
    card('draft', 'Dự thảo', n('draft'), 'int', 'snapshot', 'Hợp đồng ở trạng thái Dự thảo.', { tag: 'st:draft' }),
    card('pa', 'Chờ duyệt', n('pending_approval'), 'int', 'snapshot', 'Hợp đồng đã gửi duyệt, chờ Giám đốc.', { tag: 'st:pending_approval' }),
    card('ps', 'Chờ ký', n('pending_signature'), 'int', 'snapshot', 'Hợp đồng đã duyệt, chờ khách ký.', { tag: 'st:pending_signature' }),
    card('active', 'Đang hiệu lực', n('active', 'expiring'), 'int', 'snapshot', 'Hợp đồng Đang hiệu lực (gồm sắp hết hạn).', { tag: 'st:active' }),
    card('expiring', 'Sắp hết hạn', n('expiring'), 'int', 'snapshot', 'Đang hiệu lực và còn ≤ số ngày cảnh báo đến Ngày kết thúc.', { tag: 'st:expiring' }),
    card('ended', 'Đã kết thúc', n('ended', 'expired'), 'int', 'snapshot', 'Hợp đồng đã kết thúc/thanh lý.', { tag: 'st:ended' }),
    withPrev(card('signed', 'Doanh số ký mới', sum(signed.map(r => r.value)), 'vnd', 'period', 'Σ giá trị hợp đồng đã ký (Đang hiệu lực/Đã kết thúc) có Ngày ký trong kỳ. Nguồn: contracts.signedDate, contracts.value.', { tag: 'signedP' }), sum(signedP.map(r => r.value))),
  ];
  const charts: Chart[] = [
    { key: 'trend', title: 'Doanh số ký mới theo thời gian', kind: 'bar', unit: 'vnd', data: series(live.filter(isSigned).map(r => ({ d: D(r.signedDate), v: r.value })), c.range) },
    { key: 'status', title: 'Cơ cấu theo trạng thái', kind: 'donut', unit: 'int', data: top(live, r => r.statusLabel, () => 1, 8, k => `lbl:${k}`) },
    { key: 'type', title: 'Giá trị hợp đồng theo loại', kind: 'donut', unit: 'vnd', data: top(live, r => r.typeLabel, r => r.value, 8, k => `typ:${k}`) },
    { key: 'cus', title: 'Top khách hàng theo giá trị hợp đồng', kind: 'hbar', unit: 'vnd', data: top(live, r => r.customerName, r => r.value, 8, k => `cus:${k}`) },
  ];
  return finish('contracts', 'Báo cáo hợp đồng', 'Tình trạng, giá trị và hạn hợp đồng; doanh số ký mới trong kỳ.', c, cards, charts, cCols, rows.map(r => cRow(r, c)), [NO_REV]);
}

export function buildSales(rows: ContractIn[], c: Ctx): ReportResult {
  const live = rows.filter(r => r.status !== 'cancelled'), signed = live.filter(r => isSigned(r) && inR(r.signedDate, c.range)), prevS = live.filter(r => isSigned(r) && inR(r.signedDate, c.prev));
  const v = sum(signed.map(r => r.value)), pv = sum(prevS.map(r => r.value));
  const cards = [
    withPrev(card('signed', 'Doanh số ký mới', v, 'vnd', 'period', 'Σ giá trị hợp đồng đã ký (Đang hiệu lực/Đã kết thúc) có Ngày ký trong kỳ. Nguồn: contracts.signedDate, contracts.value.', { tag: 'signedP' }), pv),
    withPrev(card('count', 'Số hợp đồng ký mới', signed.length, 'int', 'period', 'Số hợp đồng đã ký trong kỳ.', { tag: 'signedP' }), prevS.length),
    card('avg', 'Giá trị TB / hợp đồng', signed.length ? Math.round(v / signed.length) : null, 'vnd', 'period', 'Doanh số ký mới ÷ số hợp đồng ký mới.'),
    card('growth', 'Tăng trưởng so với kỳ trước', growthPct(v, pv), 'pct', 'period', '(Doanh số kỳ này − kỳ trước) ÷ kỳ trước. Không tính được khi kỳ trước bằng 0.'),
  ];
  const charts: Chart[] = [
    { key: 'trend', title: 'Doanh số ký mới theo thời gian', kind: 'area', unit: 'vnd', data: series(live.filter(isSigned).map(r => ({ d: D(r.signedDate), v: r.value })), c.range) },
    { key: 'owner', title: 'Xếp hạng nhân viên kinh doanh', kind: 'hbar', unit: 'vnd', data: top(signed, r => r.ownerName, r => r.value, 10, k => `signedP+own:${k}`) },
    { key: 'type', title: 'Cơ cấu doanh số theo loại hợp đồng', kind: 'donut', unit: 'vnd', data: top(signed, r => r.typeLabel, r => r.value, 8, k => `signedP+typ:${k}`) },
    { key: 'cus', title: 'Top khách hàng theo giá trị ký mới', kind: 'hbar', unit: 'vnd', data: top(signed, r => r.customerName, r => r.value, 8, k => `signedP+cus:${k}`) },
  ];
  return finish('sales', 'Báo cáo doanh số', 'Doanh số ký mới theo Ngày ký — tách biệt với giá trị cơ hội, doanh thu, tiền thu và công nợ.', c, cards, charts, cCols, live.filter(isSigned).map(r => cRow(r, c)),
    ['Doanh số ký mới ≠ giá trị cơ hội (tiềm năng) ≠ doanh thu ghi nhận ≠ tiền đã thu ≠ công nợ. Báo cáo này chỉ tính doanh số ký mới.', NO_REV, 'Chưa có mục tiêu/KPI doanh số nên chưa có “doanh số so với mục tiêu” và dịch vụ chi tiết.']);
}

// ================= CÔNG VIỆC =================
export function buildTasks(rows: TaskIn[], c: Ctx): ReportResult {
  const created = rows.filter(r => inR(r.createdAt, c.range)), createdP = rows.filter(r => inR(r.createdAt, c.prev)).length;
  const done = rows.filter(r => r.statusGroup === 'done' && inR(r.completedAt, c.range)), doneP = rows.filter(r => r.statusGroup === 'done' && inR(r.completedAt, c.prev)).length;
  const withDl = done.filter(r => r.deadlineAt && r.completedAt), onTime = withDl.filter(r => Date.parse(r.completedAt!) <= Date.parse(r.deadlineAt!));
  const days = done.map(r => { const a = D(r.createdAt), b = D(r.completedAt); return a && b ? Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000)) : null; }).filter((x): x is number => x !== null);
  const cards = [
    card('total', 'Tổng công việc', rows.length, 'int', 'snapshot', 'Công việc chưa bị xóa trong phạm vi quyền. Nguồn: tasks.', { tag: '' }),
    withPrev(card('new', 'Công việc mới', created.length, 'int', 'period', 'Công việc có Ngày tạo trong kỳ.', { tag: 'period' }), createdP),
    card('doing', 'Đang xử lý', rows.filter(r => r.statusGroup === 'doing' || r.statusGroup === 'waiting').length, 'int', 'snapshot', 'Công việc ở nhóm trạng thái Đang làm/Chờ.', { tag: 'active' }),
    withPrev(card('done', 'Hoàn thành trong kỳ', done.length, 'int', 'period', 'Công việc hoàn thành có Ngày hoàn thành trong kỳ.', { tag: 'doneP' }), doneP),
    card('overdue', 'Quá hạn', rows.filter(r => r.overdue).length, 'int', 'snapshot', 'Công việc chưa hoàn thành và đã quá Hạn chót tại thời điểm xem.', { tag: 'overdue' }),
    card('ontime', 'Tỷ lệ hoàn thành đúng hạn', pct(onTime.length, withDl.length), 'pct', 'period', 'Số việc hoàn thành trước/đúng Hạn chót ÷ số việc hoàn thành trong kỳ có Hạn chót.'),
    card('avgDays', 'Thời gian thực hiện TB', avg(days), 'days', 'period', 'Trung bình số ngày từ Ngày tạo đến Ngày hoàn thành của việc hoàn thành trong kỳ.'),
  ];
  const charts: Chart[] = [
    { key: 'status', title: 'Cơ cấu trạng thái hiện tại', kind: 'donut', unit: 'int', data: top(rows, r => r.status, () => 1, 8, k => `stt:${k}`) },
    { key: 'trend', title: 'Hoàn thành theo thời gian', kind: 'bar', unit: 'int', data: series(rows.filter(r => r.statusGroup === 'done').map(r => ({ d: D(r.completedAt), v: 1 })), c.range) },
    { key: 'cus', title: 'Công việc theo khách hàng', kind: 'hbar', unit: 'int', data: top(rows.filter(r => r.customerName), r => r.customerName, () => 1, 8, k => `cus:${k}`) },
    { key: 'owner', title: 'Hiệu suất theo nhân viên (hoàn thành / quá hạn)', kind: 'hbar', unit: 'int', seriesNames: ['Hoàn thành trong kỳ', 'Quá hạn'], data: top(rows, r => r.ownerName, r => (r.statusGroup === 'done' && inR(r.completedAt, c.range) ? 1 : 0), 8, k => `own:${k}`, r => (r.overdue ? 1 : 0)) },
  ];
  const t: TRow[] = rows.map(r => ({ cells: { code: r.code, title: r.title, customer: r.customerName, status: r.status, owner: r.ownerName, deadline: D(r.deadlineAt), completedAt: D(r.completedAt), overdue: r.overdue ? 'Quá hạn' : '' }, href: `/tasks/${r.id}`,
    tags: [...(inR(r.createdAt, c.range) ? ['period'] : []), ...(r.statusGroup === 'doing' || r.statusGroup === 'waiting' ? ['active'] : []), ...(r.statusGroup === 'done' && inR(r.completedAt, c.range) ? ['doneP', ...bucketTag(c, r.completedAt)] : []), ...(r.overdue ? ['overdue'] : []), `stt:${r.status}`, ...(r.customerName ? [`cus:${r.customerName}`] : []), `own:${r.ownerName || 'Chưa xác định'}`] }));
  return finish('tasks', 'Báo cáo công việc', 'Khối lượng, tiến độ và tỷ lệ đúng hạn.', c, cards, charts,
    [col('code', 'Mã'), col('title', 'Công việc'), col('customer', 'Khách hàng'), col('status', 'Trạng thái'), col('owner', 'Phụ trách'), col('deadline', 'Hạn chót', 'date'), col('completedAt', 'Hoàn thành', 'date'), col('overdue', 'Quá hạn')], t,
    ['Chưa có module Dự án nên chưa có báo cáo tiến độ dự án.']);
}

// ================= CHĂM SÓC KHÁCH HÀNG =================
export function buildCare(rows: TicketIn[], c: Ctx): ReportResult {
  const p = rows.filter(r => inR(r.receivedAt, c.range)), pp = rows.filter(r => inR(r.receivedAt, c.prev)).length;
  const isRes = (r: TicketIn) => r.status === 'resolved' || r.status === 'closed', isOpen = (r: TicketIn) => !isRes(r);
  const late = (r: TicketIn) => isOpen(r) && !!r.resolveDueAt && Date.parse(r.resolveDueAt) < c.nowMs;
  const mins = (a: string | null, b: string | null) => (a && b ? Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 60_000)) : null);
  const resp = p.map(r => mins(r.receivedAt, r.firstRespondedAt)).filter((x): x is number => x !== null), solved = p.map(r => (isRes(r) ? mins(r.receivedAt, r.resolvedAt) : null)).filter((x): x is number => x !== null);
  const cards = [
    withPrev(card('total', 'Yêu cầu hỗ trợ', p.length, 'int', 'period', 'Yêu cầu có Ngày tiếp nhận trong kỳ. Nguồn: supportTickets.receivedAt.', { tag: 'period' }), pp),
    card('new', 'Mới', p.filter(r => r.status === 'new').length, 'int', 'period', 'Yêu cầu trong kỳ ở trạng thái Mới.', { tag: 'period+st:new' }),
    card('prog', 'Đang xử lý', p.filter(r => r.status === 'in_progress' || r.status === 'waiting_customer').length, 'int', 'period', 'Yêu cầu trong kỳ đang xử lý hoặc chờ khách.', { tag: 'period+working' }),
    card('res', 'Đã giải quyết', p.filter(isRes).length, 'int', 'period', 'Yêu cầu trong kỳ ở trạng thái Đã giải quyết/Đã đóng.', { tag: 'period+resolved' }),
    card('late', 'Quá hạn xử lý', rows.filter(late).length, 'int', 'snapshot', 'Yêu cầu chưa giải quyết và đã quá Hạn xử lý (SLA) tại thời điểm xem.', { tag: 'late' }),
    card('rate', 'Tỷ lệ giải quyết', pct(p.filter(isRes).length, p.length), 'pct', 'period', 'Đã giải quyết ÷ tổng yêu cầu tiếp nhận trong kỳ.'),
    card('resp', 'Phản hồi đầu TB', avg(resp), 'min', 'period', 'Trung bình thời gian từ tiếp nhận đến phản hồi đầu tiên (phút), yêu cầu trong kỳ đã được phản hồi.'),
    card('solve', 'Xử lý xong TB', avg(solved), 'min', 'period', 'Trung bình thời gian từ tiếp nhận đến giải quyết (phút), yêu cầu trong kỳ đã giải quyết.'),
  ];
  const charts: Chart[] = [
    { key: 'trend', title: 'Yêu cầu tiếp nhận theo thời gian', kind: 'area', unit: 'int', data: series(rows.map(r => ({ d: D(r.receivedAt), v: 1 })), c.range) },
    { key: 'status', title: 'Cơ cấu trạng thái (trong kỳ)', kind: 'donut', unit: 'int', data: top(p, r => r.statusLabel, () => 1, 8, k => `period+lbl:${k}`) },
    { key: 'prio', title: 'Theo mức ưu tiên (trong kỳ)', kind: 'donut', unit: 'int', data: top(p, r => r.priorityLabel, () => 1, 6, k => `period+pri:${k}`) },
    { key: 'asg', title: 'Theo nhân viên xử lý (trong kỳ)', kind: 'hbar', unit: 'int', data: top(p, r => r.assigneeName, () => 1, 8, k => `period+asg:${k}`) },
  ];
  const t: TRow[] = rows.map(r => ({ cells: { code: r.code, title: r.title, customer: r.customerName, priority: r.priorityLabel, status: r.statusLabel, assignee: r.assigneeName, receivedAt: D(r.receivedAt), resolvedAt: D(r.resolvedAt) }, href: `/care/tickets/${r.id}`,
    tags: [...(inR(r.receivedAt, c.range) ? ['period', ...bucketTag(c, r.receivedAt)] : []), `st:${r.status}`, `lbl:${r.statusLabel}`, `pri:${r.priorityLabel}`, `asg:${r.assigneeName || 'Chưa xác định'}`, ...(r.status === 'in_progress' || r.status === 'waiting_customer' ? ['working'] : []), ...(isRes(r) ? ['resolved'] : []), ...(late(r) ? ['late'] : [])] }));
  return finish('care', 'Báo cáo chăm sóc khách hàng', 'Yêu cầu hỗ trợ, thời gian phản hồi/xử lý và tỷ lệ giải quyết.', c, cards, charts,
    [col('code', 'Mã'), col('title', 'Yêu cầu'), col('customer', 'Khách hàng'), col('priority', 'Ưu tiên'), col('status', 'Trạng thái'), col('assignee', 'Xử lý'), col('receivedAt', 'Tiếp nhận', 'date'), col('resolvedAt', 'Giải quyết', 'date')], t,
    ['Chưa có dữ liệu khiếu nại riêng và mức độ hài lòng nên các chỉ số này chưa được tính.']);
}

// ================= THANH TOÁN & CÔNG NỢ =================
/** Nhận hỗn hợp: các khoản phải thu (debt) và các lần thu chưa hủy (pay). Trạng thái/tuổi nợ tính theo ngày xem báo cáo (giờ VN). */
export function buildReceivables(rows: RecvIn[], c: Ctx): ReportResult {
  const today = D(new Date(c.nowMs).toISOString()) ?? '', debts = rows.filter((r): r is DebtIn => r.kind === 'debt'), pays = rows.filter((r): r is PayIn => r.kind === 'pay');
  const rem = (r: DebtIn) => remainingOf(r.amount, r.paidAmount), od = (r: DebtIn) => overdueDays(r.dueDate, rem(r), today), st = (r: DebtIn) => receivableStatus(r.amount, r.paidAmount, r.dueDate, today);
  const open = debts.filter(r => rem(r) > 0), late = open.filter(r => od(r) > 0), dueP = debts.filter(r => inR(r.dueDate, c.range));
  const collected = pays.filter(p => inR(p.paidDate, c.range)), collectedPrev = sum(pays.filter(p => inR(p.paidDate, c.prev)).map(p => p.amount));
  const planned = sum(debts.map(r => r.amount)), paid = sum(debts.map(r => r.paidAmount));
  const cards = [
    withPrev(card('collected', 'Đã thu trong kỳ', sum(collected.map(p => p.amount)), 'vnd', 'period', 'Σ số tiền các lần thu (chưa hủy) có Ngày thu trong kỳ. So với kỳ liền trước. Nguồn: receivablePayments.', { tag: '' }), collectedPrev),
    card('outstanding', 'Còn phải thu', sum(open.map(rem)), 'vnd', 'snapshot', 'Σ (phải thu − đã thu) của các khoản chưa thu đủ, tại thời điểm xem.', { tag: 'open' }),
    card('overdue', 'Nợ quá hạn', sum(late.map(rem)), 'vnd', 'snapshot', 'Phần còn phải thu của các khoản có Hạn thu trước ngày hôm nay.', { tag: 'st:overdue' }),
    card('overdueCount', 'Số khoản quá hạn', late.length, 'int', 'snapshot', 'Số khoản còn nợ và đã quá hạn thu.', { tag: 'st:overdue' }),
    card('due', 'Đến hạn trong kỳ', sum(dueP.map(r => r.amount)), 'vnd', 'period', 'Σ số phải thu của các khoản có Hạn thu nằm trong kỳ (kể cả đã thu).', { tag: 'due' }),
    card('rate', 'Tỷ lệ đã thu lũy kế', pct(paid, planned), 'pct', 'snapshot', 'Σ đã thu ÷ Σ kế hoạch thu của mọi khoản trong phạm vi.'),
    card('planned', 'Tổng kế hoạch thu', planned, 'vnd', 'snapshot', 'Σ số phải thu của mọi khoản đã lập kế hoạch.', { tag: '' }),
  ];
  const ageData: ChartPoint[] = AGING.map(a => ({ name: a.label, value: sum(open.filter(r => agingKey(od(r)) === a.key).map(rem)), tag: `age:${a.key}` }));
  const charts: Chart[] = [
    { key: 'trend', title: 'Tiền đã thu theo thời gian', kind: 'bar', unit: 'vnd', data: series(pays.map(p => ({ d: p.paidDate, v: p.amount })), c.range) },
    { key: 'aging', title: 'Tuổi nợ (phần còn phải thu)', kind: 'hbar', unit: 'vnd', data: ageData },
    { key: 'cus', title: 'Khách hàng còn nợ nhiều nhất', kind: 'hbar', unit: 'vnd', data: top(open, r => r.customerName, rem, 8, k => `open+cus:${k}`) },
    { key: 'owner', title: 'Công nợ theo nhân viên phụ trách', kind: 'hbar', unit: 'vnd', data: top(open, r => r.ownerName, rem, 8, k => `open+own:${k}`) },
    { key: 'method', title: 'Tiền thu trong kỳ theo phương thức', kind: 'donut', unit: 'vnd', data: top(collected, p => METHOD_LABEL[p.method as keyof typeof METHOD_LABEL] ?? p.method, p => p.amount, 5) },
  ];
  const cols = [col('contract', 'Hợp đồng'), col('customer', 'Khách hàng'), col('label', 'Đợt'), col('amount', 'Phải thu', 'vnd'), col('paid', 'Đã thu', 'vnd'), col('remaining', 'Còn lại', 'vnd'), col('dueDate', 'Hạn thu', 'date'), col('overdue', 'Quá hạn', 'days'), col('status', 'Trạng thái'), col('owner', 'Phụ trách')];
  const t: TRow[] = debts.map(r => ({ cells: { contract: r.contractCode, customer: r.customerName, label: r.label, amount: r.amount, paid: r.paidAmount, remaining: rem(r), dueDate: r.dueDate, overdue: od(r), status: R_STATUS_LABEL[st(r)], owner: r.ownerName }, href: `/contracts/${r.contractId}`,
    tags: [...(rem(r) > 0 ? ['open', `age:${agingKey(od(r))}`] : []), `st:${st(r)}`, ...(inR(r.dueDate, c.range) ? ['due'] : []), `cus:${r.customerName || 'Chưa xác định'}`, `own:${r.ownerName || 'Chưa xác định'}`, ...bucketTag(c, r.dueDate)] }));
  return finish('receivables', 'Báo cáo thanh toán & công nợ', 'Tiền đã thu, công nợ phải thu và tuổi nợ theo kế hoạch thu của hợp đồng đã ký.', c, cards, charts, cols, t,
    ['Chỉ gồm các hợp đồng đã được Kế toán lập kế hoạch thu; hợp đồng chưa lập kế hoạch chưa nằm trong số liệu công nợ.', 'Tiền đã thu ≠ doanh số ký mới ≠ doanh thu ghi nhận. Hệ thống chưa có chính sách ghi nhận doanh thu.']);
}
