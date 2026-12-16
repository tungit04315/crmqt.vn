// Tìm kiếm toàn hệ thống cho thanh tìm kiếm trên đầu trang. Dùng đúng các hàm tải dữ liệu theo phạm vi quyền của báo cáo nên mỗi người chỉ tìm thấy dữ liệu mình được xem.
import type { Ctx } from './auth';
import { loadContracts, loadCustomers, loadOpps, loadTasks, type Loaded } from './reports';
import { MIN_QUERY, cleanQuery, score } from '../search-core';

export interface Hit { id: string; code: string; title: string; sub: string; href: string }
export interface SearchGroup { key: string; label: string; hits: Hit[]; more: boolean }
const LIMIT = 5;

async function run<T extends { id: string; code: string }>(q: string, key: string, label: string, load: (c: Ctx) => Promise<Loaded<T>>, c: Ctx, f: (r: T) => { title: string; sub: string; extra: string[]; href: string }): Promise<SearchGroup | null> {
  let l: Loaded<T>; try { l = await load(c); } catch { return null; } // vai trò không có quyền xem nhóm này → bỏ qua, không báo lỗi
  const ranked = l.items.map(w => { const x = f(w.row); return { s: score(q, w.row.code, x.title, [x.sub, ...x.extra]), hit: { id: w.row.id, code: w.row.code, title: x.title, sub: x.sub, href: x.href } }; })
    .filter(r => r.s > 0).sort((a, b) => b.s - a.s || b.hit.code.localeCompare(a.hit.code));
  return ranked.length ? { key, label, hits: ranked.slice(0, LIMIT).map(r => r.hit), more: ranked.length > LIMIT } : null;
}
export async function globalSearch(c: Ctx, raw: unknown) {
  const q = cleanQuery(raw); if (q.length < MIN_QUERY) return { q, groups: [] as SearchGroup[] };
  const groups = await Promise.all([
    run(q, 'customers', 'Khách hàng', loadCustomers, c, r => ({ title: r.name, sub: r.groupName || r.industry, extra: [r.source], href: `/customers/${r.id}` })),
    run(q, 'contracts', 'Hợp đồng', loadContracts, c, r => ({ title: r.title, sub: r.customerName, extra: [r.statusLabel, r.typeLabel], href: `/contracts/${r.id}` })),
    run(q, 'opportunities', 'Cơ hội bán hàng', loadOpps, c, r => ({ title: r.title, sub: r.customerName, extra: [r.stageName], href: `/opportunities/${r.id}` })),
    run(q, 'tasks', 'Công việc', loadTasks, c, r => ({ title: r.title, sub: r.customerName, extra: [], href: `/tasks/${r.id}` })),
  ]);
  return { q, groups: groups.filter((g): g is SearchGroup => !!g) };
}
