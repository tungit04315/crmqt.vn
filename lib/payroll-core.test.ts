import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { commissionFor, DEFAULT_SETTINGS, parseSettings, kindKeyOf, kindName, parseTiers, proratedSalary, standardDaysOf, tiersFor } from './payroll-core';

const T = [{ from: 0, rate: 3 }, { from: 50_000_000, rate: 5 }, { from: 100_000_000, rate: 7 }];
describe('hoa hồng bậc thang', () => {
  it('lũy tiến từng phần', () => { assert.equal(commissionFor(120_000_000, T, 'progressive'), 1_500_000 + 2_500_000 + 1_400_000); assert.equal(commissionFor(30_000_000, T, 'progressive'), 900_000); assert.equal(commissionFor(50_000_000, T, 'progressive'), 1_500_000); });
  it('cả mức: bậc đạt được áp cho toàn bộ', () => { assert.equal(commissionFor(120_000_000, T, 'whole'), 8_400_000); assert.equal(commissionFor(49_999_999, T, 'whole'), 1_500_000); assert.equal(commissionFor(50_000_000, T, 'whole'), 2_500_000); });
  it('không có bậc / doanh thu ≤ 0 → 0', () => { assert.equal(commissionFor(1e8, [], 'whole'), 0); assert.equal(commissionFor(-5, T, 'progressive'), 0); });
  it('kiểm tra bậc: bắt đầu từ 0, không trùng, tỷ lệ 0–100, tự sắp xếp', () => {
    assert.equal(parseTiers([{ from: 10, rate: 3 }], 'x').ok, false); assert.equal(parseTiers([{ from: 0, rate: 3 }, { from: 0, rate: 4 }], 'x').ok, false); assert.equal(parseTiers([{ from: 0, rate: 101 }], 'x').ok, false);
    const r = parseTiers([{ from: '100', rate: '5' }, { from: 0, rate: 3 }], 'x'); assert.ok(r.ok); if (r.ok) assert.deepEqual(r.value.map(t => t.from), [0, 100]);
  });
  it('bảng riêng theo loại dịch vụ ưu tiên hơn bảng chung', () => {
    const r = parseSettings({ ...DEFAULT_SETTINGS, commission: { ...DEFAULT_SETTINGS.commission, tiers: T, byKind: { seo: [{ from: 0, rate: 10 }] } } }); assert.ok(r.ok);
    if (r.ok) { assert.equal(tiersFor(r.value, 'seo')[0].rate, 10); assert.equal(tiersFor(r.value, 'web')[0].rate, 3); assert.equal(tiersFor(r.value, null)[0].rate, 3); }
  });
});
describe('cấu hình & ngày công', () => {
  it('cấu hình mặc định hợp lệ; sai giờ / ngày trả lương bị từ chối', () => {
    assert.ok(parseSettings(DEFAULT_SETTINGS).ok); assert.equal(parseSettings({ ...DEFAULT_SETTINGS, workStart: '18:00' }).ok, false); assert.equal(parseSettings({ ...DEFAULT_SETTINGS, payday: 40 }).ok, false); assert.equal(parseSettings({ ...DEFAULT_SETTINGS, workWeekdays: [] }).ok, false);
  });
  it('ngày công chuẩn: cố định hoặc tự đếm theo tuần làm việc', () => {
    assert.equal(standardDaysOf({ ...DEFAULT_SETTINGS, standardDays: { mode: 'fixed', fixed: 26 } }, '2026-12'), 26);
    assert.equal(standardDaysOf({ ...DEFAULT_SETTINGS, workWeekdays: [1, 2, 3, 4, 5] }, '2026-12'), 23); // 12/2026: 23 ngày T2–T6
    assert.equal(standardDaysOf(DEFAULT_SETTINGS, '2026-12'), 27);
  });
  it('lương theo ngày công', () => { assert.equal(proratedSalary(10_400_000, 26, 20), 8_000_000); assert.equal(proratedSalary(1, 0, 5), 0); });
  it('bảng hoa hồng riêng cho mẫu hợp đồng tùy chỉnh: giữ khóa custom:, bỏ khóa lạ, đặt tên', () => {
    const r = parseSettings({ ...DEFAULT_SETTINGS, commission: { ...DEFAULT_SETTINGS.commission, byKind: { 'custom:HĐDV-LOGO': [{ from: 0, rate: 7 }], 'custom:RONG': [], 'bậy.bạ': [{ from: 0, rate: 1 }], 'custom:a.b': [{ from: 0, rate: 1 }] } } });
    assert.ok(r.ok); if (!r.ok) return; const b = r.value.commission.byKind;
    assert.equal(b['custom:HĐDV-LOGO']?.[0].rate, 7); assert.equal(b['custom:RONG'], null); assert.ok(!('bậy.bạ' in b) && !('custom:a.b' in b));
    assert.equal(tiersFor(r.value, 'custom:HĐDV-LOGO')[0].rate, 7); assert.equal(tiersFor(r.value, 'custom:RONG'), r.value.commission.tiers);
    assert.equal(kindName('custom:HĐDV-LOGO'), 'HĐDV-LOGO'); assert.equal(kindName('custom:X', { 'custom:X': 'Logo' }), 'Logo'); assert.equal(kindName('seo'), 'SEO');
    assert.equal(kindKeyOf('custom', 'HĐDV-LOGO'), 'custom:HĐDV-LOGO'); assert.equal(kindKeyOf('custom', ''), null); assert.equal(kindKeyOf('web'), 'web'); assert.equal(kindKeyOf(null), null);
  });
});
