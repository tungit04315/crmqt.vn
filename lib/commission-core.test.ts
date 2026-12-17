import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeAll, eventsFor, fullyPaidMonth, parseShares, sharesFor, type CContract } from './commission-core';
import { DEFAULT_SETTINGS } from './payroll-core';

const C: CContract = { id: 'k1', code: 'HD1', kind: 'seo', value: 100_000_000, signedDate: '2026-11-20', status: 'active', ownerUid: 'u' };
describe('doanh thu ghi nhận (ký + thu đủ)', () => {
  it('50% khi ký, 50% khi thu đủ — đúng tháng', () => {
    const pays = [{ contractId: 'k1', amount: 60_000_000, paidDate: '2026-11-25' }, { contractId: 'k1', amount: 40_000_000, paidDate: '2026-12-10' }];
    assert.deepEqual(eventsFor(C, pays, 50, '2026-11').map(e => [e.part, e.amount]), [['sign', 50_000_000]]);
    assert.deepEqual(eventsFor(C, pays, 50, '2026-12').map(e => [e.part, e.amount]), [['collect', 50_000_000]]);
    assert.equal(eventsFor(C, pays, 50, '2027-01').length, 0);
  });
  it('thu đủ cùng tháng ký → cả hai phần; chưa thu đủ → chỉ phần ký; 100% khi ký → không có phần thu', () => {
    assert.equal(eventsFor(C, [{ contractId: 'k1', amount: 100_000_000, paidDate: '2026-11-21' }], 50, '2026-11').length, 2);
    assert.equal(eventsFor(C, [{ contractId: 'k1', amount: 99_000_000, paidDate: '2026-11-21' }], 50, '2026-12').length, 0);
    assert.equal(eventsFor(C, [{ contractId: 'k1', amount: 100_000_000, paidDate: '2026-12-01' }], 100, '2026-12').length, 0);
  });
  it('hợp đồng nháp / đã hủy / chưa có ngày ký không có doanh thu', () => { for (const status of ['draft', 'cancelled', 'pending_signature']) assert.equal(eventsFor({ ...C, status }, [], 50, '2026-11').length, 0); assert.equal(eventsFor({ ...C, signedDate: null }, [], 50, '2026-11').length, 0); });
  it('tháng thu đủ: cộng dồn theo thứ tự ngày', () => { assert.equal(fullyPaidMonth(10, [{ contractId: 'k', amount: 6, paidDate: '2026-12-02' }, { contractId: 'k', amount: 5, paidDate: '2026-11-02' }]), '2026-12'); assert.equal(fullyPaidMonth(0, []), null); });
});
describe('chia & tính hoa hồng', () => {
  it('chia mặc định 100% cho người phụ trách; kiểm tra tổng = 100', () => {
    assert.deepEqual(sharesFor(undefined, 'e1'), [{ employeeId: 'e1', percent: 100 }]); assert.deepEqual(sharesFor(undefined, null), []);
    assert.equal(parseShares([{ employeeId: 'a', percent: 60 }, { employeeId: 'b', percent: 30 }]).ok, false); assert.equal(parseShares([{ employeeId: 'a', percent: 50 }, { employeeId: 'a', percent: 50 }]).ok, false); assert.ok(parseShares([{ employeeId: 'a', percent: 60 }, { employeeId: 'b', percent: 40 }]).ok);
  });
  it('bậc thang theo tổng doanh thu tháng của từng người, bảng riêng theo loại dịch vụ', () => {
    const s = { ...DEFAULT_SETTINGS, commission: { ...DEFAULT_SETTINGS.commission, method: 'progressive' as const, tiers: [{ from: 0, rate: 3 }, { from: 50_000_000, rate: 5 }], byKind: { web: null, seo: [{ from: 0, rate: 10 }], tick: null } } };
    const r = computeAll(s, [{ employeeId: 'a', kind: 'web', part: 'sign', code: 'H1', revenue: 40_000_000 }, { employeeId: 'a', kind: null, part: 'sign', code: 'H2', revenue: 30_000_000 }, { employeeId: 'a', kind: 'seo', part: 'collect', code: 'H3', revenue: 10_000_000 }, { employeeId: 'b', kind: 'web', part: 'sign', code: 'H4', revenue: 20_000_000 }]);
    assert.equal(r.get('a')!.commission, 2_500_000 + 1_000_000); assert.equal(r.get('a')!.revenue, 80_000_000); assert.equal(r.get('a')!.groups.length, 2); assert.equal(r.get('b')!.commission, 600_000);
  });
  it('hợp đồng mẫu tùy chỉnh: có bảng riêng thì dùng bảng riêng, không thì bảng chung', () => {
    const s = { ...DEFAULT_SETTINGS, commission: { ...DEFAULT_SETTINGS.commission, method: 'progressive' as const, tiers: [{ from: 0, rate: 3 }], byKind: { web: null, seo: null, tick: null, 'custom:LOGO': [{ from: 0, rate: 10 }] } } };
    const r = computeAll(s, [{ employeeId: 'a', kind: 'custom:LOGO', part: 'sign', code: 'H1', revenue: 10_000_000 }, { employeeId: 'a', kind: 'custom:KHAC', part: 'sign', code: 'H2', revenue: 10_000_000 }]).get('a')!;
    assert.equal(r.commission, 1_000_000 + 300_000); assert.ok(r.groups.some(g => g.label === 'Bảng riêng LOGO'));
  });
});
