import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { canSeeCustomer, customerScopePlan } from './customer-scope';

const P = (role: string, departmentId: string | null = 'dA') => ({ uid: 'u1', role, departmentId });
describe('phạm vi xem khách hàng', () => {
  it('Nhân viên KD: chỉ khách của mình', () => {
    assert.deepEqual(customerScopePlan(P('sales')), [{ ownerUid: 'u1' }]);
    assert.equal(canSeeCustomer(P('sales'), { ownerUid: 'u1' }), true); assert.equal(canSeeCustomer(P('sales'), { ownerUid: 'u2', departmentId: 'dA' }), false);
  });
  it('Trưởng phòng: khách mình + khách của phòng; chưa có phòng ban → chỉ khách mình', () => {
    assert.deepEqual(customerScopePlan(P('manager')), [{ ownerUid: 'u1' }, { departmentId: 'dA' }]);
    assert.equal(canSeeCustomer(P('manager'), { ownerUid: 'u2', departmentId: 'dA' }), true); assert.equal(canSeeCustomer(P('manager'), { ownerUid: 'u2', departmentId: 'dB' }), false);
    assert.deepEqual(customerScopePlan(P('manager', null)), [{ ownerUid: 'u1' }]);
  });
  it('vai trò toàn công ty xem tất cả; vai trò lạ → chỉ của mình (an toàn mặc định)', () => {
    for (const r of ['super_admin', 'director', 'accountant', 'operations', 'customer_service']) assert.deepEqual(customerScopePlan(P(r)), [{}]);
    assert.deepEqual(customerScopePlan(P('khong-biet')), [{ ownerUid: 'u1' }]);
  });
});
