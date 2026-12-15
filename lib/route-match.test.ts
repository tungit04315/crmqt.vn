import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { routeExists } from './route-match';
type Gen = { buildPatterns: () => string[]; render: (p: string[]) => string };
const loadGen = async () => (await import(new URL('../scripts/gen-routes.mjs', import.meta.url).href)) as Gen; // nạp động: script .mjs thuần, không có kiểu

const P = ['/', '/customers', '/customers/[id]', '/contracts/view/[status]', '/docs/[...slug]', '/shop/[[...rest]]', '/settings/users'];
describe('so khớp trang đã có', () => {
  it('trang tĩnh, động, bỏ qua query/hash/dấu / cuối', () => {
    for (const ok of ['/', '/customers', '/customers/', '/customers/abc123', '/customers?x=1', '/contracts/view/active', '/docs/a', '/docs/a/b/c', '/shop', '/shop/x/y', '/settings/users']) assert.equal(routeExists(ok, P), true, ok);
  });
  it('trang chưa có → false', () => {
    for (const no of ['/kpi', '/hr', '/customers/abc/extra', '/contracts/view', '/docs', '/settings']) assert.equal(routeExists(no, P), false, no);
  });
});
describe('danh sách trang tự sinh', () => {
  it('lib/routes-manifest.ts khớp với thư mục app/ (chạy `npm run gen:routes` nếu test này lỗi)', async () => {
    const { buildPatterns, render } = await loadGen();
    assert.equal(readFileSync(new URL('./routes-manifest.ts', import.meta.url), 'utf8'), render(buildPatterns()));
  });
  it('các tính năng chưa có trang bị chặn; trang đã có thì không', async () => {
    const p = (await loadGen()).buildPatterns();
    for (const h of ['/kpi', '/sales']) assert.equal(routeExists(h, p), false, h);
    for (const h of ['/dashboard', '/customers', '/tasks', '/projects', '/projects/new', '/notifications', '/reports', '/settings/users', '/hr', '/attendance', '/payroll']) assert.equal(routeExists(h, p), true, h);
  });
});
