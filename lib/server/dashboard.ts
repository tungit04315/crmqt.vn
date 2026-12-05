// Trang Tổng quan: gom dữ liệu THẬT từ các phân hệ. Chỉ đọc. Dùng lại đúng các bộ tải + bộ dựng của báo cáo nên thừa hưởng nguyên
// phân quyền (vai trò xem được báo cáo nào thì thấy mục tương ứng) và phạm vi dữ liệu (công ty / phòng ban / của mình).
import type { Ctx } from './auth';
import { HttpError } from './errors';
import { departmentNames, loadContracts, loadCare, loadCustomers, loadOpps, loadReceivables, loadTasks, type Loaded } from './reports';
import { buildCare, buildContracts, buildCustomers, buildOpportunities, buildReceivables, buildSales, buildTasks } from '../reports/build';
import { applyFilters, parseQuery } from '../reports/query';
import { reportsForRole, type ReportKey } from '../reports/registry';
import { buildAlerts, buildFeed, buildStats, buildUpcoming, colorStages, mergeRevenue, ranked, taskSummary } from '../dashboard-build';
import { getConfig } from './sales-config';
import { DEFAULT_CONFIG } from '../pipeline-core';

export async function dashboard(c: Ctx, sp: URLSearchParams, nowMs = Date.now()) {
  const p = parseQuery(sp, nowMs); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  const allowed = new Set<ReportKey>(reportsForRole(c.role).map(r => r.key));
  const ctx = { range: p.range, prev: p.prev, nowMs };
  const depIds = new Set<string>();
  const memo = new Map<unknown, Promise<Loaded<never> | null>>(), failed: string[] = [];
  // Mỗi nguồn dữ liệu chỉ tải một lần; một nguồn lỗi không làm hỏng cả trang.
  const load = async <T,>(key: ReportKey, fn: (c: Ctx) => Promise<Loaded<T>>): Promise<Loaded<T> | null> => {
    if (!allowed.has(key)) return null;
    if (typeof fn !== 'function') throw new HttpError(500, 'internal', `Thiếu hàm tải dữ liệu "${key}" — hãy chép đè lib/server/reports.ts từ bản vá mới nhất.`);
    if (!memo.has(fn)) memo.set(fn, fn(c).catch(() => { failed.push(key); return null; }) as Promise<Loaded<never> | null>);
    const l = (await memo.get(fn)) as Loaded<T> | null;
    if (l) for (const i of l.items) if (i.departmentId) depIds.add(i.departmentId); // danh sách phòng ban lấy TRƯỚC khi lọc để bộ lọc không tự co lại
    return l ? { ...l, items: applyFilters(l.items, p.q) } : null;
  };
  const [cus, opp, con, rec, tsk, care] = await Promise.all([load('customers', loadCustomers), load('opportunities', loadOpps), load('contracts', loadContracts), load('receivables', loadReceivables), load('tasks', loadTasks), load('care', loadCare)]);
  const rows = <T,>(l: Loaded<T> | null) => l?.items.map(i => i.row);
  const sales = con && allowed.has('sales') ? buildSales(rows(con)!, ctx) : undefined;
  const res = {
    sales, contracts: con ? buildContracts(rows(con)!, ctx) : undefined, receivables: rec ? buildReceivables(rows(rec)!, ctx) : undefined,
    customers: cus ? buildCustomers(rows(cus)!, ctx) : undefined, opportunities: opp ? buildOpportunities(rows(opp)!, ctx) : undefined,
    tasks: tsk ? buildTasks(rows(tsk)!, ctx) : undefined, care: care ? buildCare(rows(care)!, ctx) : undefined,
  };
  const chart = (r: { charts: { key: string; data: { name: string; value: number }[] }[] } | undefined, k: string) => r?.charts.find(x => x.key === k)?.data;
  // Phòng ban để lọc: lấy từ mọi nguồn đã tải (không dùng "chi nhánh" — hệ thống chưa có dữ liệu chi nhánh).
  const departments = await departmentNames(c.orgId, [...depIds]);
  const stages = opp ? await getConfig(c.orgId).then(x => x.stages, () => DEFAULT_CONFIG.stages) : DEFAULT_CONFIG.stages;
  return {
    range: p.range, prev: p.prev, query: p.q, generatedAt: new Date(nowMs).toISOString(),
    stats: buildStats(res),
    revenue: mergeRevenue(res.sales, res.receivables),
    services: ranked(chart(res.sales, 'type'), 6),
    tasks: taskSummary(res.tasks),
    pipeline: colorStages(chart(res.opportunities, 'stage'), stages),
    topEmployees: ranked(chart(res.sales, 'owner'), 5),
    topCustomers: ranked(chart(res.sales, 'cus'), 5),
    feed: buildFeed({ range: p.range, customers: rows(cus), contracts: rows(con), recv: rows(rec), tasks: rows(tsk) }),
    alerts: buildAlerts(res),
    upcoming: tsk ? buildUpcoming(tsk.items, nowMs) : null,
    partial: [cus, opp, con, rec, tsk, care].some(l => l?.partial),
    failed, options: { departments },
    can: { any: allowed.size > 0 },
  };
}
