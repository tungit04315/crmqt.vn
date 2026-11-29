import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { agingKey, parseDueDate, parsePayment, parsePlan, parseVoid, receivableStatus, recvScope, suggestPlan, overdueDays } from './receivable-core';

describe('trạng thái & tuổi nợ', () => {
  it('trạng thái theo số đã thu và hạn', () => {
    assert.equal(receivableStatus(100, 100, '2026-01-01', '2026-11-01'), 'paid');
    assert.equal(receivableStatus(100, 0, '2026-10-01', '2026-11-01'), 'overdue');
    assert.equal(receivableStatus(100, 40, '2026-10-01', '2026-11-01'), 'overdue');
    assert.equal(receivableStatus(100, 40, '2026-12-01', '2026-11-01'), 'partial');
    assert.equal(receivableStatus(100, 0, '2026-12-01', '2026-11-01'), 'unpaid');
    assert.equal(receivableStatus(100, 0, '2026-11-01', '2026-11-01'), 'unpaid');
  });
  it('số ngày quá hạn và nhóm tuổi nợ', () => {
    assert.equal(overdueDays('2026-10-22', 5, '2026-11-01'), 10);
    assert.equal(overdueDays('2026-10-22', 0, '2026-11-01'), 0);
    assert.deepEqual([0, 1, 30, 31, 60, 61, 90, 91].map(agingKey), ['current', 'd1_30', 'd1_30', 'd31_60', 'd31_60', 'd61_90', 'd61_90', 'd90p']);
  });
});
describe('phạm vi', () => {
  it('theo vai trò', () => {
    assert.equal(recvScope({ uid: 'a', role: 'accountant', departmentId: null }).kind, 'company');
    assert.equal(recvScope({ uid: 'a', role: 'manager', departmentId: 'd' }).kind, 'department');
    assert.equal(recvScope({ uid: 'a', role: 'manager', departmentId: null }).kind, 'none');
    assert.equal(recvScope({ uid: 'a', role: 'sales', departmentId: 'd' }).kind, 'own');
    assert.equal(recvScope({ uid: 'a', role: 'customer_service', departmentId: 'd' }).kind, 'none');
  });
});
describe('parsePlan', () => {
  const ok = [{ label: 'Đợt 1', amount: 600, dueDate: '2026-12-01' }, { label: 'Đợt 2', amount: 400, dueDate: '2027-01-01' }];
  it('hợp lệ khi tổng bằng giá trị hợp đồng', () => assert.equal(parsePlan({ items: ok }, 1000).ok, true));
  it('từ chối sai tổng, thiếu hạn, số tiền không nguyên, rỗng', () => {
    assert.equal(parsePlan({ items: ok }, 999).ok, false);
    assert.equal(parsePlan({ items: [{ ...ok[0], dueDate: '' }, ok[1]] }, 1000).ok, false);
    assert.equal(parsePlan({ items: [{ ...ok[0], amount: 600.5 }, { ...ok[1], amount: 399.5 }] }, 1000).ok, false);
    assert.equal(parsePlan({ items: [] }, 1000).ok, false);
    assert.equal(parsePlan({}, 1000).ok, false);
  });
});
describe('parsePayment', () => {
  const p = (o: object, rem = 500) => parsePayment({ amount: 100, paidDate: '2026-11-20', method: 'transfer', ...o }, rem, '2026-11-25');
  it('hợp lệ', () => assert.equal(p({}).ok, true));
  it('từ chối vượt số còn lại, ngày tương lai, phương thức lạ, số âm', () => {
    assert.equal(p({ amount: 501 }).ok, false);
    assert.equal(p({ paidDate: '2026-11-26' }).ok, false);
    assert.equal(p({ method: 'bitcoin' }).ok, false);
    assert.equal(p({ amount: -1 }).ok, false);
    assert.equal(p({ amount: 0 }).ok, false);
  });
});
describe('khác', () => {
  it('parseDueDate / parseVoid', () => {
    assert.equal(parseDueDate({ dueDate: '2026-12-31' }).ok, true);
    assert.equal(parseDueDate({ dueDate: '31/12/2026' }).ok, false);
    assert.equal(parseVoid({ reason: 'ab' }).ok, false);
    assert.equal(parseVoid({ reason: 'Nhập nhầm' }).ok, true);
  });
  it('suggestPlan', () => {
    assert.equal(suggestPlan([{ index: 1, amount: 10, condition: 'x' }], '2026-11-01')[0].dueDate, '2026-11-01');
    const s = suggestPlan([{ index: 1, amount: 5, condition: 'a' }, { index: 2, amount: 5, condition: 'b' }], '2026-11-01');
    assert.deepEqual(s.map(x => x.dueDate), ['2026-11-01', '']);
  });
});
