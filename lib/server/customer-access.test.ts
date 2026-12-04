import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { canAccessCustomer } from './customer-access';
import { leadScopePlan } from '../customer-scope';

const C = (role: string, departmentId: string | null = 'dA') => ({ uid: 'u1', role, departmentId });
describe('quyền thao tác trên khách hàng (máy chủ)', () => {
  it('vai trò toàn công ty luôn được', () => { for (const r of ['super_admin', 'director', 'accountant', 'operations', 'customer_service']) assert.equal(canAccessCustomer(C(r), { ownerUid: 'x' }), true); });
  it('Nhân viên KD: chỉ khách của mình', () => {
    assert.equal(canAccessCustomer(C('sales'), { ownerUid: 'u1' }), true);
    assert.equal(canAccessCustomer(C('sales'), { ownerUid: 'u2', departmentId: 'dA' }), false);
  });
  it('Trưởng phòng: khách của phòng (denormalised hoặc theo người phụ trách), không phải phòng khác', () => {
    assert.equal(canAccessCustomer(C('manager'), { ownerUid: 'u2', departmentId: 'dA' }), true);
    assert.equal(canAccessCustomer(C('manager'), { ownerUid: 'u2' }, 'dA'), true);
    assert.equal(canAccessCustomer(C('manager'), { ownerUid: 'u2', departmentId: 'dB' }, 'dB'), false);
    assert.equal(canAccessCustomer(C('manager', null), { ownerUid: 'u2', departmentId: null }, null), false);
  });
});
describe('phạm vi xem Lead', () => {
  const P = (role: string, departmentId: string | null = 'dA') => ({ uid: 'u1', role, departmentId });
  it('theo vai trò', () => {
    assert.deepEqual(leadScopePlan(P('director')), [{}]);
    assert.deepEqual(leadScopePlan(P('manager')), [{ ownerUid: 'u1' }, { departmentId: 'dA' }]);
    assert.deepEqual(leadScopePlan(P('sales')), [{ ownerUid: 'u1' }]);
    assert.deepEqual(leadScopePlan(P('accountant')), []);
  });
});
