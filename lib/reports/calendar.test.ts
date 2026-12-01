import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fmtDay, monthGrid, rangeOf, shiftMonth } from './calendar';
import { compactVnd } from './export';
import { buildAlerts, buildStats, mergeRevenue, ranked } from '../dashboard-build';

describe('lịch', () => {
  it('lưới tháng: Thứ 2 là đầu tuần, đủ số ngày', () => {
    const g = monthGrid('2026-11'); // 01/11/2026 là Chủ nhật → 6 ô trống
    assert.equal(g.filter(x => x === null).length, 6); assert.equal(g.filter(Boolean).length, 30); assert.equal(g[6], '2026-11-01');
    assert.equal(monthGrid('2026-02').filter(Boolean).length, 28); assert.equal(monthGrid('2028-02').filter(Boolean).length, 29);
    assert.equal(monthGrid('2026-06')[0], '2026-06-01'); // 01/06/2026 là Thứ 2
  });
  it('chuyển tháng qua năm', () => { assert.equal(shiftMonth('2026-12', 1), '2027-01'); assert.equal(shiftMonth('2026-01', -1), '2025-12'); assert.equal(shiftMonth('2026-11', 14), '2028-01'); });
  it('định dạng ngày & khoảng', () => {
    assert.equal(fmtDay('2026-11-05'), '05/11/2026');
    const now = Date.parse('2026-11-25T04:00:00Z');
    assert.deepEqual(rangeOf({ period: 'thisMonth' }, now), { from: '2026-11-01', to: '2026-11-25' });
    assert.deepEqual(rangeOf({ period: 'custom', from: '2026-10-03', to: '2026-10-09' }, now), { from: '2026-10-03', to: '2026-10-09' });
    assert.deepEqual(rangeOf({ period: 'custom', from: 'x', to: 'y' }, now), { from: '2026-11-01', to: '2026-11-25' }); // sai → về tháng hiện tại
  });
});
describe('định dạng tiền gọn', () => {
  it('tỷ / triệu / đồng', () => {
    assert.equal(compactVnd(1_234_000_000), '1,23 tỷ'); assert.equal(compactVnd(2_500_000_000), '2,5 tỷ');
    assert.equal(compactVnd(12_340_000), '12,3 triệu'); assert.equal(compactVnd(950_000), '950.000 ₫'); assert.equal(compactVnd(0), '0 ₫');
  });
});
describe('ghép số liệu Tổng quan', () => {
  it('doanh số & tiền thu ghép theo mốc thời gian; thiếu nguồn → null', () => {
    const r = (d: { name: string; value: number }[]) => ({ charts: [{ key: 'trend', data: d }] }) as never;
    assert.deepEqual(mergeRevenue(r([{ name: '2026-11', value: 5 }]), r([{ name: '2026-11', value: 2 }, { name: '2026-12', value: 3 }])), [{ name: '2026-11', signed: 5, collected: 2 }, { name: '2026-12', signed: 0, collected: 3 }]);
    assert.equal(mergeRevenue(undefined, undefined), null);
  });
  it('xếp hạng: bỏ giá trị 0, tính tỷ trọng trên TỔNG', () => {
    assert.deepEqual(ranked([{ name: 'A', value: 75 }, { name: 'B', value: 25 }, { name: 'C', value: 0 }], 1), [{ name: 'A', value: 75, share: 75 }]);
    assert.equal(ranked(undefined), null);
  });
  it('cảnh báo chỉ hiện khi > 0; thẻ thiếu quyền → bỏ qua', () => {
    const c = (k: string, v: number) => ({ key: k, value: v });
    const a = buildAlerts({ tasks: { cards: [c('overdue', 0)] } as never, receivables: { cards: [c('overdueCount', 2), c('overdue', 3_000_000)] } as never });
    assert.equal(a.length, 1); assert.match(a[0].text, /2 khoản công nợ quá hạn.*3 triệu/);
    assert.deepEqual(buildStats({}), []);
  });
});
