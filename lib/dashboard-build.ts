// Tổng hợp cho trang Tổng quan — HÀM THUẦN. Không tự định nghĩa lại chỉ số: dùng thẻ/biểu đồ của các bộ dựng báo cáo (lib/reports/build.ts)
// rồi chỉ ghép/rút gọn để hiển thị. Phân quyền & phạm vi dữ liệu đã áp dụng ở lib/server/dashboard.ts trước khi gọi.
import type { Card, Chart, ReportResult } from './reports/types';
import type { ContractIn, CustomerIn, OppIn, RecvIn, TaskIn } from './reports/build';
import { dateOf, inRange, type Range } from './reports/period';
import type { Stage } from './pipeline-core';

export interface DashStat { key: string; label: string; value: number | null; format: 'int' | 'vnd' | 'pct'; growth: number | null; href: string; basis: 'period' | 'snapshot'; def: string }
export interface RevenuePoint { name: string; signed: number; collected: number }
export interface Slice { name: string; value: number }
export interface Ranked { name: string; value: number; count?: number; share: number }
export interface FeedItem { at: string; kind: 'customer' | 'contract' | 'payment' | 'task'; text: string; href: string | null }
export interface DashAlert { level: 'danger' | 'warning' | 'info'; text: string; href: string; count: number }
export interface Upcoming { id: string; title: string; customerName: string; ownerName: string; deadline: string; overdue: boolean; href: string }

type Results = Partial<Record<'sales' | 'receivables' | 'customers' | 'opportunities' | 'tasks' | 'care' | 'contracts', ReportResult>>;
const cardOf = (r: ReportResult | undefined, k: string): Card | undefined => r?.cards.find(c => c.key === k);
const chartOf = (r: ReportResult | undefined, k: string): Chart | undefined => r?.charts.find(c => c.key === k);
const fmtVnd = (n: number) => (Math.abs(n) >= 1e9 ? `${(Math.round(n / 1e7) / 100).toLocaleString('vi-VN')} tỷ` : Math.abs(n) >= 1e6 ? `${(Math.round(n / 1e5) / 10).toLocaleString('vi-VN')} triệu` : `${n.toLocaleString('vi-VN')} ₫`);

export function buildStats(r: Results): DashStat[] {
  const spec: { from: keyof Results; card: string; label: string; format: DashStat['format']; href: string }[] = [
    { from: 'sales', card: 'signed', label: 'Doanh số ký mới', format: 'vnd', href: '/reports/sales' },
    { from: 'receivables', card: 'collected', label: 'Tiền đã thu', format: 'vnd', href: '/reports/receivables' },
    { from: 'receivables', card: 'outstanding', label: 'Công nợ còn phải thu', format: 'vnd', href: '/finance' },
    { from: 'customers', card: 'new', label: 'Khách hàng mới', format: 'int', href: '/reports/customers' },
    { from: 'opportunities', card: 'openValue', label: 'Giá trị cơ hội đang mở', format: 'vnd', href: '/reports/opportunities' },
    { from: 'tasks', card: 'overdue', label: 'Công việc quá hạn', format: 'int', href: '/reports/tasks' },
  ];
  const out: DashStat[] = [];
  for (const s of spec) {
    const c = cardOf(r[s.from], s.card); if (!c) continue;
    out.push({ key: `${s.from}.${s.card}`, label: s.label, value: c.value, format: s.format, growth: c.growth ?? null, href: s.href, basis: c.basis, def: c.def });
  }
  return out;
}

/** Ghép doanh số ký mới (hợp đồng) và tiền đã thu (thanh toán) theo cùng mốc thời gian — hai chỉ số KHÁC NHAU, vẽ thành hai đường. */
export function mergeRevenue(sales: ReportResult | undefined, recv: ReportResult | undefined): RevenuePoint[] | null {
  const a = chartOf(sales, 'trend')?.data, b = chartOf(recv, 'trend')?.data;
  if (!a && !b) return null;
  const names = [...new Set([...(a ?? []).map(x => x.name), ...(b ?? []).map(x => x.name)])].sort();
  const ma = new Map((a ?? []).map(x => [x.name, x.value])), mb = new Map((b ?? []).map(x => [x.name, x.value]));
  return names.map(name => ({ name, signed: ma.get(name) ?? 0, collected: mb.get(name) ?? 0 }));
}

export const ranked = (data: { name: string; value: number; value2?: number }[] | undefined, n = 5): Ranked[] | null => {
  if (!data) return null;
  const rows = data.filter(x => x.value > 0).slice(0, n), total = data.reduce((s, x) => s + Math.max(0, x.value), 0);
  return rows.map(x => ({ name: x.name, value: x.value, share: total ? Math.round((x.value / total) * 1000) / 10 : 0 }));
};

export function taskSummary(tasks: ReportResult | undefined) {
  const slices = chartOf(tasks, 'status')?.data; if (!slices) return null;
  const total = slices.reduce((s, x) => s + x.value, 0), done = cardOf(tasks, 'done')?.value ?? 0;
  return { slices: slices.map(x => ({ name: x.name, value: x.value })), total, completionPct: total ? Math.round(((done as number) / total) * 1000) / 10 : null };
}

export function buildAlerts(r: Results): DashAlert[] {
  const out: DashAlert[] = [], v = (res: ReportResult | undefined, k: string) => (cardOf(res, k)?.value ?? 0) as number;
  const od = v(r.receivables, 'overdueCount'); if (od > 0) out.push({ level: 'danger', count: od, text: `${od} khoản công nợ quá hạn, tổng ${fmtVnd(v(r.receivables, 'overdue'))}`, href: '/finance' });
  const lt = v(r.tasks, 'overdue'); if (lt > 0) out.push({ level: 'danger', count: lt, text: `${lt} công việc đã quá hạn`, href: '/tasks' });
  const lc = v(r.care, 'late'); if (lc > 0) out.push({ level: 'warning', count: lc, text: `${lc} yêu cầu chăm sóc quá hạn xử lý`, href: '/reports/care' });
  const ex = v(r.contracts, 'expiring'); if (ex > 0) out.push({ level: 'warning', count: ex, text: `${ex} hợp đồng sắp hết hạn`, href: '/contracts' });
  return out;
}

export function buildFeed(i: { range: Range; customers?: CustomerIn[]; contracts?: ContractIn[]; recv?: RecvIn[]; tasks?: TaskIn[] }, n = 8): FeedItem[] {
  const out: FeedItem[] = [], inR = (d: string | null) => inRange(d, i.range);
  for (const c of i.customers ?? []) { const d = dateOf(c.createdAt); if (inR(d)) out.push({ at: c.createdAt!, kind: 'customer', text: `Khách hàng mới: ${c.name}`, href: `/customers/${c.id}` }); }
  for (const c of i.contracts ?? []) { if ((c.status === 'active' || c.status === 'ended') && c.signedDate && inR(c.signedDate)) out.push({ at: c.signedDate + 'T00:00:00.000Z', kind: 'contract', text: `Ký hợp đồng ${c.code} – ${c.customerName || c.title} (${fmtVnd(c.value)})`, href: `/contracts/${c.id}` }); }
  for (const p of i.recv ?? []) { if (p.kind === 'pay' && inR(p.paidDate)) out.push({ at: p.paidDate + 'T00:00:00.000Z', kind: 'payment', text: `Thu ${fmtVnd(p.amount)} từ ${p.customerName || 'khách hàng'}`, href: '/finance' }); }
  for (const t of i.tasks ?? []) { if (t.statusGroup === 'done' && t.completedAt && inR(dateOf(t.completedAt))) out.push({ at: t.completedAt, kind: 'task', text: `Hoàn thành công việc: ${t.title}`, href: `/tasks/${t.id}` }); }
  return out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, n);
}

export function buildUpcoming(tasks: { row: TaskIn }[], nowMs: number, n = 6): Upcoming[] {
  const today = dateOf(new Date(nowMs).toISOString())!;
  return tasks.filter(t => t.row.statusGroup !== 'done' && t.row.statusGroup !== 'cancelled' && t.row.deadlineAt)
    .map(t => ({ id: t.row.id, title: t.row.title, customerName: t.row.customerName, ownerName: t.row.ownerName, deadline: t.row.deadlineAt!, overdue: t.row.overdue, href: `/tasks/${t.row.id}` }))
    .filter(t => (dateOf(t.deadline) ?? '') >= today || t.overdue).sort((a, b) => Number(b.overdue) - Number(a.overdue) || a.deadline.localeCompare(b.deadline)).slice(0, n);
}

export type { OppIn };

export const STAGE_FALLBACK_COLOR = '#94a3b8';
/** Gắn màu của giai đoạn (đúng màu thanh trên trang Pipeline) và xếp theo thứ tự giai đoạn; giai đoạn không còn trong cấu hình xếp cuối, màu xám. */
export function colorStages(data: { name: string; value: number }[] | undefined, stages: Pick<Stage, 'name' | 'color'>[]): { name: string; value: number; color: string }[] | null {
  if (!data) return null;
  const idx = new Map(stages.map((s, i) => [s.name, i] as const));
  return data.map(d => ({ ...d, color: stages.find(s => s.name === d.name)?.color ?? STAGE_FALLBACK_COLOR }))
    .sort((a, b) => (idx.get(a.name) ?? 999) - (idx.get(b.name) ?? 999));
}
