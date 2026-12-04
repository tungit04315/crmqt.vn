import { beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDb } from './testing/fake-firestore';
import type { Ctx } from './auth';
import { HttpError } from './errors';

let fake = new FakeDb();
mock.module('./firebase-admin', { namedExports: { adminDb: () => fake, adminAuth: () => { throw new Error('không dùng'); } } });
let D: typeof import('./customer-dup');
const ctx = (role: string, org = 'org1'): Ctx => ({ uid: 's1', name: 's1', role, orgId: org, departmentId: null, branchId: null });
beforeEach(async () => {
  fake = new FakeDb(); D = await import('./customer-dup');
  fake.data.set('customers/c1', { organizationId: 'org1', code: 'KH1', name: 'Khách A', ownerUid: 'other', phone: '0901', email: 'a@x.vn', taxCode: '0123456789', deletedAt: null });
  fake.data.set('customers/c2', { organizationId: 'org2', code: 'KH9', name: 'Khác', ownerUid: 'z', phone: '0777', deletedAt: null });
  fake.data.set('customers/c3', { organizationId: 'org1', code: 'KH3', name: 'Đã xóa', ownerUid: 'o', phone: '0555', deletedAt: 'x' });
});
describe('khách nghi trùng', () => {
  it('thấy khách của người khác trong cùng công ty (chỉ mã + tên)', async () => {
    assert.deepEqual(await D.findCustomerDuplicate(ctx('sales'), { phone: '0901' }), { duplicate: { id: 'c1', code: 'KH1', name: 'Khách A' } });
    assert.equal((await D.findCustomerDuplicate(ctx('sales'), { email: 'a@x.vn' })).duplicate?.id, 'c1');
  });
  it('bỏ qua: chính nó, đã xóa, công ty khác, ô trống', async () => {
    assert.equal((await D.findCustomerDuplicate(ctx('sales'), { phone: '0901', excludeId: 'c1' })).duplicate, null);
    assert.equal((await D.findCustomerDuplicate(ctx('sales'), { phone: '0555' })).duplicate, null);
    assert.equal((await D.findCustomerDuplicate(ctx('sales'), { phone: '0777' })).duplicate, null);
    assert.equal((await D.findCustomerDuplicate(ctx('sales'), {})).duplicate, null);
  });
  it('vai trò không được ghi khách hàng → 403', async () => {
    await assert.rejects(D.findCustomerDuplicate(ctx('accountant'), { phone: '0901' }), (e: unknown) => e instanceof HttpError && e.status === 403);
  });
});
