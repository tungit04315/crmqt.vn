// Lớp truy vấn báo cáo dùng chung. Nguyên tắc: (1) CHỈ ĐỌC, không ghi dữ liệu nghiệp vụ; (2) tái sử dụng các hàm list của từng phân hệ để thừa hưởng
// đúng phạm vi quyền (không tự định nghĩa lại); (3) kiểm tra quyền ở máy chủ; (4) mọi lần XUẤT đều ghi nhật ký (reportAuditLogs) trước khi trả file.
import { Timestamp } from 'firebase-admin/firestore';
import { adminDb } from './firebase-admin';
import { HttpError } from './errors';
import type { Ctx } from './auth';
import { listOpportunities } from './opportunities';
import { listQuotations } from './quotations';
import { listContracts } from './contracts';
import { getTaskConfig, listTasks } from './tasks';
import { listTickets } from './care';
import { listReceivables, listPaymentsInScope } from './receivables';
import { getCompany } from './company';
import { renderPdfDefinition } from './contract-pdf';
import { Q_STATUS_LABEL } from '../quotation-core';
import { C_STATUS_LABEL, TYPE_LABEL } from '../contract-core';
import { KIND_SIGN_FIELDS } from '../contract-doc/model';
import { LEAD_STATUS } from '../../types/lead';
import { buildCare, buildContracts, buildCustomers, buildLeads, buildOpportunities, buildQuotations, buildReceivables, buildSales, buildTasks } from '../reports/build';
import type { ContractIn, CustomerIn, RecvIn, LeadIn, OppIn, QuoteIn, TaskIn, TicketIn } from '../reports/build';
import { applyFilters, crmScope, inDataScope, parseQuery, type ReportQuery } from '../reports/query';
import { EXPORT_ROLES, HEADLINE, REPORTS, PENDING_REPORTS, findReport, reportsForRole, type ReportKey } from '../reports/registry';
import { matchTag } from '../reports/tags';
import { pdfDefinition, reportFileName, toCsv, toMatrix } from '../reports/export';
import type { ReportResult } from '../reports/types';

const CRM_LIMIT = 3000, PAGE_LIMIT = 50, MAX_PAGES = 20; // tasks/care phân trang theo con trỏ: tối đa 1.000 bản ghi mới nhất
export interface W<T> { ownerUid: string; departmentId: string | null; customerId?: string; customerName?: string; row: T }
export interface Loaded<T> { items: W<T>[]; partial: boolean }
const iso = (t: unknown): string | null => (t instanceof Timestamp ? t.toDate().toISOString() : null);
const forbidden = (m = 'Bạn không có quyền xem báo cáo này.') => new HttpError(403, 'forbidden', m);

async function userMap(orgId: string) {
  const s = await adminDb().collection('users').where('organizationId', '==', orgId).get();
  return new Map<string, { departmentId: string | null; name: string }>(s.docs.map(d => [d.id, { departmentId: (d.data().departmentId ?? null) as string | null, name: (d.data().displayName || d.data().email || d.id) as string }] as [string, { departmentId: string | null; name: string }]));
}

// ---------------- Tải dữ liệu theo từng báo cáo ----------------
export async function loadCustomers(c: Ctx): Promise<Loaded<CustomerIn>> {
  const scope = crmScope('customers', c); if (scope.kind === 'none') throw forbidden(scope.reason);
  const [snap, users] = await Promise.all([adminDb().collection('customers').where('organizationId', '==', c.orgId).limit(CRM_LIMIT + 1).get(), userMap(c.orgId)]);
  const items = snap.docs.filter(d => !d.data().deletedAt).slice(0, CRM_LIMIT).map(d => {
    const v = d.data(), uid = (v.ownerUid ?? '') as string, dep = users.get(uid)?.departmentId ?? null;
    return { ownerUid: uid, departmentId: dep, customerId: d.id, customerName: (v.name || v.companyName || '') as string, row: { id: d.id, code: v.code ?? '', name: v.name || v.companyName || '', groupName: v.groupName ?? '', source: v.source ?? '', industry: v.industry ?? '', status: v.status ?? 'active', isVip: !!v.isVip, createdAt: iso(v.createdAt), ownerUid: uid, ownerName: v.ownerName ?? '' } };
  }).filter(w => inDataScope(scope, w));
  return { items, partial: snap.size > CRM_LIMIT };
}
async function loadLeads(c: Ctx): Promise<Loaded<LeadIn>> {
  const scope = crmScope('leads', c); if (scope.kind === 'none') throw forbidden(scope.reason);
  const [snap, users] = await Promise.all([adminDb().collection('leads').where('organizationId', '==', c.orgId).limit(CRM_LIMIT + 1).get(), userMap(c.orgId)]);
  const items = snap.docs.filter(d => !d.data().deletedAt).slice(0, CRM_LIMIT).map(d => {
    const v = d.data(), uid = (v.ownerUid ?? '') as string, st = (v.status ?? 'new') as keyof typeof LEAD_STATUS;
    return { ownerUid: uid, departmentId: users.get(uid)?.departmentId ?? null, row: { id: d.id, code: v.code ?? '', name: v.name ?? '', source: v.source ?? '', status: st, statusLabel: LEAD_STATUS[st] ?? st, createdAt: iso(v.createdAt), ownerUid: uid, ownerName: v.ownerName ?? '' } };
  }).filter(w => inDataScope(scope, w));
  return { items, partial: snap.size > CRM_LIMIT };
}
export async function loadOpps(c: Ctx): Promise<Loaded<OppIn>> {
  const r = await listOpportunities(c);
  return { partial: r.truncated, items: r.items.map(o => ({ ownerUid: o.ownerUid, departmentId: o.departmentId, customerId: o.customerId, customerName: o.customerName, row: { id: o.id, code: o.code, title: o.title, customerName: o.customerName, value: o.value, probability: o.probability, stageName: o.stageName, status: o.status, lostReason: o.lostReason, createdAt: o.createdAt, closedAt: o.closedAt, ownerUid: o.ownerUid, ownerName: o.ownerName } })) };
}
async function loadQuotes(c: Ctx): Promise<Loaded<QuoteIn>> {
  const r = await listQuotations(c);
  return { partial: r.truncated, items: r.items.map(q => ({ ownerUid: q.ownerUid, departmentId: q.departmentId, customerId: q.customerId, customerName: q.customerName, row: { id: q.id, code: q.code, title: q.title, customerName: q.customerName, status: q.effectiveStatus, statusLabel: Q_STATUS_LABEL[q.effectiveStatus] ?? q.effectiveStatus, grandTotal: q.status === 'cancelled' ? 0 : q.grandTotal, issueDate: q.issueDate, ownerUid: q.ownerUid, ownerName: q.ownerName } })) };
}
export async function loadContracts(c: Ctx): Promise<Loaded<ContractIn>> {
  const r = await listContracts(c);
  return { partial: r.truncated, items: r.items.map(k => ({ ownerUid: k.ownerUid, departmentId: k.departmentId, customerId: k.customerId, customerName: k.customerName, row: { id: k.id, code: k.code, title: k.title, customerName: k.customerName, typeLabel: k.docKind ? (k.docKind === 'custom' ? 'Mẫu tùy chỉnh' : KIND_SIGN_FIELDS[k.docKind]) : TYPE_LABEL[k.type], status: k.status, effectiveStatus: k.effectiveStatus, statusLabel: C_STATUS_LABEL[k.effectiveStatus] ?? k.effectiveStatus, value: k.value, signedDate: k.signedDate, endDate: k.endDate, createdAt: k.createdAt, ownerUid: k.ownerUid, ownerName: k.ownerName } })) };
}
export async function loadReceivables(c: Ctx): Promise<Loaded<RecvIn>> {
  const [r, p] = await Promise.all([listReceivables(c), listPaymentsInScope(c)]);
  const debts: W<RecvIn>[] = r.items.map(x => ({ ownerUid: x.ownerUid, departmentId: x.departmentId, customerId: x.customerId, customerName: x.customerName, row: { kind: 'debt', id: x.id, contractId: x.contractId, contractCode: x.contractCode, customerName: x.customerName, label: x.label, amount: x.amount, paidAmount: x.paidAmount, dueDate: x.dueDate, ownerUid: x.ownerUid, ownerName: x.ownerName } }));
  const cusOf = new Map<string, string>(r.items.map(x => [x.id, x.customerId] as [string, string])); // lần thu thừa hưởng khách hàng của khoản phải thu
  const pays: W<RecvIn>[] = p.items.map(x => ({ ownerUid: x.ownerUid, departmentId: x.departmentId, customerId: cusOf.get(x.receivableId), customerName: x.customerName, row: { kind: 'pay', id: x.id, customerName: x.customerName, amount: x.amount, paidDate: x.paidDate, method: x.method, ownerUid: x.ownerUid, ownerName: '' } }));
  return { partial: r.truncated || p.truncated, items: [...pays, ...debts] };
}
async function paged<T>(fetchPage: (cursor: string) => Promise<{ items: T[]; nextCursor: string | null }>): Promise<{ items: T[]; partial: boolean }> {
  const out: T[] = []; let cursor = '';
  for (let i = 0; i < MAX_PAGES; i++) { const r = await fetchPage(cursor); out.push(...r.items); if (!r.nextCursor) return { items: out, partial: false }; cursor = r.nextCursor; }
  return { items: out, partial: true };
}
export async function loadTasks(c: Ctx): Promise<Loaded<TaskIn>> {
  const r = await paged(async cursor => { const x = await listTasks(c, new URLSearchParams({ limit: String(PAGE_LIMIT), ...(cursor ? { cursor } : {}) })); return { items: x.items, nextCursor: x.nextCursor }; });
  const cfg = await getTaskConfig(c.orgId), label = new Map<string, string>(cfg.statuses.map(s => [s.key, s.label] as [string, string])); // hiển thị TÊN trạng thái, không phải mã nội bộ
  return { partial: r.partial, items: r.items.filter(t => !t.deleted).map(t => ({ ownerUid: t.ownerUid, departmentId: t.departmentId, customerId: t.customerId ?? undefined, customerName: t.customerName, row: { id: t.id, code: t.code, title: t.title, customerName: t.customerName, status: label.get(t.status) ?? t.status, statusGroup: t.statusGroup, deadlineAt: t.deadlineAt, completedAt: t.completedAt, overdue: t.overdue, createdAt: t.createdAt, ownerUid: t.ownerUid, ownerName: t.ownerName } })) };
}
const T_STATUS: Record<string, string> = { new: 'Mới', in_progress: 'Đang xử lý', waiting_customer: 'Chờ khách', resolved: 'Đã giải quyết', closed: 'Đã đóng' };
const T_PRIO: Record<string, string> = { low: 'Thấp', normal: 'Trung bình', medium: 'Trung bình', high: 'Cao', urgent: 'Khẩn cấp' };
export async function loadCare(c: Ctx): Promise<Loaded<TicketIn>> {
  const r = await paged(async cursor => { const x = await listTickets(c, new URLSearchParams({ limit: String(PAGE_LIMIT), ...(cursor ? { cursor } : {}) })); return { items: x.items, nextCursor: x.nextCursor }; });
  return { partial: r.partial, items: r.items.map(t => ({ ownerUid: t.assigneeUid ?? '', departmentId: t.departmentId, customerId: t.customerId || undefined, customerName: t.customerName, row: { id: t.id, code: t.code, title: t.title, status: t.status, statusLabel: T_STATUS[t.status] ?? t.status, priorityLabel: T_PRIO[t.priority] ?? t.priority, customerName: t.customerName, assigneeName: t.assigneeName, receivedAt: t.receivedAt, firstRespondedAt: t.firstRespondedAt, resolvedAt: t.resolvedAt, resolveDueAt: t.resolveDueAt } })) };
}

// ---------------- Chạy báo cáo ----------------
export interface ReportEnvelope { report: ReportResult; options: { owners: { uid: string; name: string }[]; departments: { id: string; name: string }[]; customers: { id: string; name: string }[] }; can: { export: boolean }; query: ReportQuery }

export async function departmentNames(orgId: string, ids: string[]) {
  if (!ids.length) return [];
  const s = await adminDb().collection('departments').where('organizationId', '==', orgId).get();
  const m = new Map<string, string>(s.docs.map(d => [d.id, ((d.data().name as string | undefined) ?? d.id) as string] as [string, string]));
  return ids.map(id => ({ id, name: m.get(id) ?? id })).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}
/** Danh sách phòng ban cho bộ lọc: Quản trị viên / Giám đốc thấy mọi phòng ban của công ty (kể cả phòng chưa có dữ liệu); vai khác thấy phòng có dữ liệu trong phạm vi + phòng của mình. */
export async function departmentOptions(c: Ctx, ids: string[]) {
  const wide = c.role === 'super_admin' || c.role === 'director', own = c.departmentId ? [c.departmentId] : [];
  if (!wide) return departmentNames(c.orgId, [...new Set([...ids, ...own])]);
  const s = await adminDb().collection('departments').where('organizationId', '==', c.orgId).get();
  const out = new Map<string, string>(s.docs.filter(d => d.data().status !== 'inactive').map(d => [d.id, ((d.data().name as string | undefined) ?? d.id) as string] as [string, string]));
  for (const x of await departmentNames(c.orgId, ids)) if (!out.has(x.id)) out.set(x.id, x.name);
  return [...out].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}
const nameOf = (x: { row: unknown }) => { const r = x.row as { ownerName?: string; assigneeName?: string }; return r.ownerName ?? r.assigneeName ?? ''; };

export async function runReport(c: Ctx, key: string, sp: URLSearchParams, nowMs = Date.now()): Promise<ReportEnvelope> {
  const def = findReport(key); if (!def) throw new HttpError(404, 'not-found', 'Không tìm thấy báo cáo.');
  if (!def.roles.includes(c.role)) throw forbidden();
  const p = parseQuery(sp, nowMs); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  const k = def.key as ReportKey, ctx = { range: p.range, prev: p.prev, nowMs };
  const run = async <T,>(load: (c: Ctx) => Promise<Loaded<T>>, build: (rows: T[], x: typeof ctx) => ReportResult) => {
    const all = await load(c), items = applyFilters(all.items, p.q);
    const r = build(items.map(i => i.row), ctx); r.partial = all.partial;
    const tagged = p.q.tag ? { ...r, rows: r.rows.filter(x => matchTag(x.tags, p.q.tag)) } : r;
    const owners = [...new Map<string, string>(all.items.filter(i => i.ownerUid).map(i => [i.ownerUid, nameOf(i) || i.ownerUid] as [string, string])).entries()].map(([uid, name]) => ({ uid, name })).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    const deps = await departmentOptions(c, [...new Set(all.items.map(i => i.departmentId).filter((x): x is string => !!x))]);
    const customers = [...new Map<string, string>(all.items.filter(i => i.customerId).map(i => [i.customerId!, i.customerName || i.customerId!] as [string, string])).entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    return { report: tagged, options: { owners, departments: deps, customers }, can: { export: EXPORT_ROLES.includes(c.role) }, query: p.q } satisfies ReportEnvelope;
  };
  switch (k) {
    case 'customers': return run(loadCustomers, buildCustomers);
    case 'leads': return run(loadLeads, buildLeads);
    case 'opportunities': return run(loadOpps, buildOpportunities);
    case 'quotations': return run(loadQuotes, buildQuotations);
    case 'contracts': return run(loadContracts, buildContracts);
    case 'sales': return run(loadContracts, buildSales);
    case 'receivables': return run(loadReceivables, buildReceivables);
    case 'tasks': return run(loadTasks, buildTasks);
    case 'care': return run(loadCare, buildCare);
  }
}

/** Trung tâm báo cáo: danh mục theo vai trò + các báo cáo chưa có dữ liệu nguồn + lượt xuất gần đây của chính người dùng. */
export async function reportCenter(c: Ctx) {
  const recent = await adminDb().collection('reportAuditLogs').where('organizationId', '==', c.orgId).where('uid', '==', c.uid).orderBy('at', 'desc').limit(8).get().catch(() => null);
  return {
    groups: reportsForRole(c.role).map(d => ({ key: d.key, group: d.group, menu: d.menu, title: d.title, description: d.description, source: d.source })), pending: PENDING_REPORTS, total: REPORTS.length, can: { export: EXPORT_ROLES.includes(c.role) },
    recent: recent?.docs.map(d => { const v = d.data(); return { id: d.id, reportKey: v.reportKey as string, action: v.action as string, format: (v.format ?? '') as string, rows: (v.rowCount ?? 0) as number, at: iso(v.at) }; }) ?? [],
  };
}

// ---------------- Xuất báo cáo ----------------
export type ExportFormat = 'csv' | 'xlsx' | 'pdf';
export async function exportReport(c: Ctx, key: string, sp: URLSearchParams, format: string, nowMs = Date.now()): Promise<Response> {
  if (!['csv', 'xlsx', 'pdf'].includes(format)) throw new HttpError(400, 'invalid', 'Định dạng xuất không hợp lệ.');
  if (!EXPORT_ROLES.includes(c.role)) throw forbidden('Bạn không có quyền xuất báo cáo.');
  const env = await runReport(c, key, sp, nowMs), r = env.report, fmt = format as ExportFormat;
  // Ghi nhật ký TRƯỚC khi trả file: nếu không ghi được thì không xuất (fail-closed).
  await adminDb().collection('reportAuditLogs').doc().set({
    organizationId: c.orgId, uid: c.uid, name: c.name, role: c.role, action: 'export', reportKey: key, format: fmt, rowCount: r.rows.length,
    filters: { period: env.query.period, from: r.range.from, to: r.range.to, ownerUid: env.query.ownerUid ?? null, departmentId: env.query.departmentId ?? null, customerId: env.query.customerId ?? null, tag: env.query.tag ?? null }, partial: r.partial, at: Timestamp.fromMillis(nowMs),
  });
  const name = reportFileName(key, r.range, fmt === 'xlsx' ? 'xlsx' : fmt);
  if (fmt === 'csv') return new Response(toCsv(toMatrix(r.columns, r.rows)), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store' } });
  if (fmt === 'xlsx') return Response.json({ filename: name, matrix: toMatrix(r.columns, r.rows), numeric: r.columns.map(c => ['vnd', 'int', 'pct', 'days', 'min'].includes(c.format)) }, { headers: { 'Cache-Control': 'no-store' } }); // file .xlsx được dựng ở trình duyệt từ đúng dữ liệu đã được duyệt quyền
  const company = (await getCompany(c.orgId))?.name || 'Doanh nghiệp';
  const at = new Date(nowMs + 7 * 3_600_000).toISOString().replace('T', ' ').slice(0, 16);
  const bytes = await renderPdfDefinition(pdfDefinition(r, { company, by: c.name, at }, r.rows));
  return new Response(bytes as BodyInit, { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store' } });
}

/** Tổng quan: chạy song song mọi báo cáo mà vai trò được xem và trả về vài chỉ số chính + một biểu đồ xu hướng nhỏ cho mỗi báo cáo.
 *  Một báo cáo lỗi không làm hỏng cả trang (ok=false kèm lý do). Dùng lại runReport nên thừa hưởng nguyên phân quyền/phạm vi dữ liệu. */
export async function reportOverview(c: Ctx, sp: URLSearchParams, nowMs = Date.now()) {
  const p = parseQuery(new URLSearchParams({ period: sp.get('period') ?? 'thisMonth', ...(sp.get('from') ? { from: sp.get('from')! } : {}), ...(sp.get('to') ? { to: sp.get('to')! } : {}) }), nowMs);
  if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  const qs = new URLSearchParams({ period: p.q.period, ...(p.q.from ? { from: p.q.from } : {}), ...(p.q.to ? { to: p.q.to } : {}) });
  const defs = reportsForRole(c.role);
  const items = await Promise.all(defs.map(async d => {
    const base = { key: d.key, group: d.group, menu: d.menu, title: d.title, description: d.description };
    try {
      const r = (await runReport(c, d.key, qs, nowMs)).report, ch = r.charts.find(x => x.kind === 'bar' || x.kind === 'area' || x.kind === 'line');
      return { ...base, ok: true as const, partial: r.partial, cards: HEADLINE[d.key].map(k => r.cards.find(x => x.key === k)).filter((x): x is NonNullable<typeof x> => !!x), spark: ch ? { title: ch.title, unit: ch.unit, data: ch.data.map(x => ({ name: x.name, value: x.value })) } : null };
    } catch (e) { return { ...base, ok: false as const, error: e instanceof HttpError ? e.message : 'Không tải được báo cáo này.' }; }
  }));
  return { range: p.range, prev: p.prev, items, pending: PENDING_REPORTS, can: { export: EXPORT_ROLES.includes(c.role) } };
}
