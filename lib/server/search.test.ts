// Kiểm thử thanh tìm kiếm toàn hệ thống: khớp không dấu, theo quyền, tách tổ chức
import { beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { Timestamp } from 'firebase-admin/firestore';
import { FakeDb } from './testing/fake-firestore';
import type { Ctx } from './auth';

let fake = new FakeDb();
mock.module('./firebase-admin', { namedExports: { adminDb: () => fake, adminAuth: () => { throw new Error('không dùng'); } } });
let S: typeof import('./search');
const ts = (d: string) => Timestamp.fromMillis(Date.parse(d + 'T03:00:00Z'));
const ctx = (uid: string, role: string, departmentId: string | null = null, org = 'org1'): Ctx => ({ uid, name: uid, role, orgId: org, departmentId, branchId: 'b1' });
const contract = (id: string, owner: string, dep: string, o: Record<string, unknown> = {}) => fake.data.set(`contracts/${id}`, { organizationId: 'org1', code: id, title: 'Hợp đồng SEO', type: 'service', status: 'active', customerId: 'c1', customerName: 'Công ty Nguyễn Văn', value: 1000, startDate: '2026-11-01', endDate: '2027-11-01', signedDate: '2026-11-10', ownerUid: owner, ownerName: owner, departmentId: dep, createdAt: ts('2026-11-01'), updatedAt: ts('2026-11-01'), version: 1, deletedAt: null, ...o });

beforeEach(async () => {
  fake = new FakeDb(); S = await import('./search');
  for (const [uid, dep] of [['salesA', 'dA'], ['salesB', 'dB']]) fake.data.set(`users/${uid}`, { organizationId: 'org1', displayName: uid, departmentId: dep });
  fake.data.set('customers/c1', { organizationId: 'org1', code: 'KH001', name: 'Công ty Nguyễn Văn', ownerUid: 'salesA', createdAt: ts('2026-11-05'), deletedAt: null });
  fake.data.set('customers/c2', { organizationId: 'org1', code: 'KH002', name: 'Trần Thị B', ownerUid: 'salesB', createdAt: ts('2026-11-05'), deletedAt: null });
  contract('HD001', 'salesA', 'dA'); contract('HD002', 'salesB', 'dB', { customerId: 'c2', customerName: 'Trần Thị B' }); contract('HDX', 'salesA', 'dA', { organizationId: 'org2' });
});
describe('tìm kiếm toàn hệ thống', () => {
  it('gõ không dấu vẫn thấy khách hàng và hợp đồng tiếng Việt; có liên kết đúng trang', async () => {
    const r = await S.globalSearch(ctx('d', 'director'), 'nguyen van'), k = r.groups.find(g => g.key === 'customers')!, h = r.groups.find(g => g.key === 'contracts')!;
    assert.equal(k.hits[0].title, 'Công ty Nguyễn Văn'); assert.equal(k.hits[0].href, '/customers/c1'); assert.equal(h.hits[0].href, '/contracts/HD001');
  });
  it('tìm theo mã; dưới 2 ký tự không tìm; không có kết quả → nhóm rỗng', async () => {
    assert.equal((await S.globalSearch(ctx('d', 'director'), 'hd002')).groups.find(g => g.key === 'contracts')!.hits[0].code, 'HD002');
    assert.equal((await S.globalSearch(ctx('d', 'director'), 'h')).groups.length, 0); assert.equal((await S.globalSearch(ctx('d', 'director'), 'zzzzqq')).groups.length, 0);
  });
  it('nhân viên kinh doanh chỉ thấy dữ liệu của mình; không lẫn tổ chức khác', async () => {
    const r = await S.globalSearch(ctx('salesA', 'sales', 'dA'), 'hd'); const codes = r.groups.flatMap(g => g.hits.map(x => x.code));
    assert.ok(codes.includes('HD001')); assert.ok(!codes.includes('HD002')); assert.ok(!codes.includes('HDX'));
    assert.ok(!(await S.globalSearch(ctx('salesA', 'sales', 'dA'), 'tran')).groups.some(g => g.key === 'customers'));
  });
});
