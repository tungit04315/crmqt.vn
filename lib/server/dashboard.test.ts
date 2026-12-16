// Kiểm thử trang Tổng quan: dữ liệu thật theo kỳ, phân quyền theo vai trò, lọc phòng ban, tách tổ chức.
import { beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { Timestamp } from 'firebase-admin/firestore';
import { FakeDb } from './testing/fake-firestore';
import type { Ctx } from './auth';
import { HttpError } from './errors';

let fake = new FakeDb();
mock.module('./firebase-admin', { namedExports: { adminDb: () => fake, adminAuth: () => { throw new Error('không dùng'); } } });
let D: typeof import('./dashboard');

const NOW = Date.parse('2026-11-25T04:00:00Z'), ts = (d: string) => Timestamp.fromMillis(Date.parse(d + 'T03:00:00Z'));
const ctx = (uid: string, role: string, departmentId: string | null = null, org = 'org1'): Ctx => ({ uid, name: uid, role, orgId: org, departmentId, branchId: 'b1' });
const dir = ctx('dir', 'director'), salesA = ctx('salesA', 'sales', 'dA'), acc = ctx('cs', 'customer_service'), other = ctx('x', 'director', null, 'org2');
const sp = (o: Record<string, string> = {}) => new URLSearchParams({ period: 'thisMonth', ...o });
const stat = (r: Awaited<ReturnType<typeof D.dashboard>>, k: string) => r.stats.find(s => s.key === k)?.value;
const contract = (id: string, owner: string, dep: string, o: Record<string, unknown> = {}) => fake.data.set(`contracts/${id}`, {
  organizationId: 'org1', code: id, title: id, type: 'service', status: 'active', customerId: 'c1', value: 1_000, startDate: '2026-11-01', endDate: '2027-11-01', signedDate: '2026-11-10',
  ownerUid: owner, ownerName: owner, departmentId: dep, createdAt: ts('2026-11-01'), updatedAt: ts('2026-11-01'), version: 1, deletedAt: null, ...o });

beforeEach(async () => {
  fake = new FakeDb(); D = await import('./dashboard');
  for (const [uid, dep] of [['salesA', 'dA'], ['salesB', 'dB']]) fake.data.set(`users/${uid}`, { organizationId: 'org1', displayName: uid, departmentId: dep });
  fake.data.set('departments/dA', { organizationId: 'org1', name: 'Phòng A' }); fake.data.set('departments/dB', { organizationId: 'org1', name: 'Phòng B' });
  fake.data.set('customers/c1', { organizationId: 'org1', code: 'KH1', name: 'Khách 1', ownerUid: 'salesA', createdAt: ts('2026-11-05'), deletedAt: null });
  contract('HD1', 'salesA', 'dA', { value: 5_000 }); contract('HD2', 'salesB', 'dB', { value: 7_000 });
  contract('HD3', 'salesA', 'dA', { status: 'draft', signedDate: null, value: 9_999 });
  contract('HDX', 'salesA', 'dA', { organizationId: 'org2', value: 123_456 });
});

describe('Tổng quan dùng số liệu thật', () => {
  it('Giám đốc: doanh số ký mới = tổng hợp đồng đã ký trong kỳ, bỏ nháp và tổ chức khác', async () => {
    const r = await D.dashboard(dir, sp(), NOW);
    assert.equal(stat(r, 'sales.signed'), 12_000);
    assert.deepEqual(r.topEmployees?.map(x => [x.name, x.value]), [['salesB', 7_000], ['salesA', 5_000]]);
    assert.equal(r.topEmployees![0].share, 58.3);
    assert.ok(r.feed.some(f => f.kind === 'contract' && f.text.includes('HD1')));
    assert.ok(r.feed.some(f => f.kind === 'customer'));
  });
  it('kỳ khác (tháng trước) không có doanh số; khoảng tùy chọn đúng ngày', async () => {
    assert.equal(stat(await D.dashboard(dir, sp({ period: 'lastMonth' }), NOW), 'sales.signed'), 0);
    assert.equal(stat(await D.dashboard(dir, sp({ period: 'custom', from: '2026-11-10', to: '2026-11-10' }), NOW), 'sales.signed'), 12_000);
    assert.equal(stat(await D.dashboard(dir, sp({ period: 'custom', from: '2026-11-11', to: '2026-11-20' }), NOW), 'sales.signed'), 0);
  });
  it('lọc phòng ban chỉ tính phòng đó; danh sách phòng ban không co lại khi đang lọc', async () => {
    const r = await D.dashboard(dir, sp({ departmentId: 'dA' }), NOW);
    assert.equal(stat(r, 'sales.signed'), 5_000);
    assert.deepEqual(r.options.departments.map(d => d.id).sort(), ['dA', 'dB']);
    fake.data.set('departments/dC', { organizationId: 'org1', name: 'Phòng chưa có dữ liệu' }); assert.ok((await D.dashboard(dir, sp({}), NOW)).options.departments.some(d => d.id === 'dC'));
  });
  it('Nhân viên KD chỉ thấy phần của mình', async () => {
    assert.equal(stat(await D.dashboard(salesA, sp(), NOW), 'sales.signed'), 5_000);
  });
  it('CSKH không có quyền báo cáo doanh số → không có mục doanh số, không lỗi', async () => {
    const r = await D.dashboard(acc, sp(), NOW);
    assert.equal(stat(r, 'sales.signed'), undefined);
    assert.equal(r.topEmployees, null);
  });
  it('tách tổ chức', async () => {
    assert.equal(stat(await D.dashboard(other, sp(), NOW), 'sales.signed'), 123_456); // chỉ thấy dữ liệu tổ chức của mình
  });
  it('tham số sai → 400', async () => {
    await assert.rejects(D.dashboard(dir, sp({ period: 'custom', from: 'x', to: 'y' }), NOW), (e: unknown) => e instanceof HttpError && e.status === 400);
    await assert.rejects(D.dashboard(dir, sp({ period: 'bậy' }), NOW), (e: unknown) => e instanceof HttpError && e.status === 400);
  });
});
