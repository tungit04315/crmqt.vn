import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { baseFor, computeLine, parseAdjustments, parseProfile, type SalaryProfile } from './payroll-calc';

const P: SalaryProfile = { payBasis: 'attendance', rates: [{ from: '2026-01-01', amount: 10_000_000 }, { from: '2026-12-15', amount: 13_000_000 }], items: [{ kind: 'allowance', name: 'Ăn trưa', amount: 780_000 }, { kind: 'deduction', name: 'BHXH', amount: 1_050_000 }] };
describe('tính lương', () => {
  it('mức lương theo ngày hiệu lực (mức hiệu lực tới cuối tháng)', () => { assert.equal(baseFor(P.rates, '2026-11'), 10_000_000); assert.equal(baseFor(P.rates, '2026-12'), 13_000_000); assert.equal(baseFor(P.rates, '2025-12'), 0); });
  it('lương theo ngày công + phụ cấp + thưởng + hoa hồng − khấu trừ', () => {
    const l = computeLine({ profile: P, month: '2026-11', standardDays: 26, workedDays: 13, adjustments: [{ type: 'bonus', name: 'Thưởng KPI', amount: 500_000 }, { type: 'deduction', name: 'Phạt', amount: 100_000 }], commission: 2_000_000 });
    assert.equal(l.baseSalary, 5_000_000); assert.equal(l.gross, 5_000_000 + 780_000 + 500_000 + 2_000_000); assert.equal(l.deductionTotal, 1_150_000); assert.equal(l.net, 8_280_000 - 1_150_000);
  });
  it('làm vượt ngày công chuẩn không vượt lương cơ bản; lương cố định không theo công; chưa có hồ sơ lương = 0', () => {
    assert.equal(computeLine({ profile: P, month: '2026-11', standardDays: 26, workedDays: 30, adjustments: [] }).baseSalary, 10_000_000);
    assert.equal(computeLine({ profile: { ...P, payBasis: 'fixed' }, month: '2026-11', standardDays: 26, workedDays: 0, adjustments: [] }).baseSalary, 10_000_000);
    assert.equal(computeLine({ profile: null, month: '2026-11', standardDays: 26, workedDays: 20, adjustments: [] }).net, 0);
  });
  it('thực lĩnh không âm', () => assert.equal(computeLine({ profile: { payBasis: 'fixed', rates: [], items: [{ kind: 'deduction', name: 'x', amount: 5 }] }, month: '2026-11', standardDays: 26, workedDays: 0, adjustments: [] }).net, 0));
  it('kiểm tra dữ liệu nhập', () => {
    assert.equal(parseProfile({ rates: [{ from: '2026-01-01', amount: -1 }], items: [] }).ok, false); assert.equal(parseProfile({ rates: [{ from: '2026-01-01', amount: 1 }, { from: '2026-01-01', amount: 2 }], items: [] }).ok, false);
    assert.ok(parseProfile({ rates: [{ from: '2026-02-01', amount: '9000000' }, { from: '2026-01-01', amount: 1 }], items: [{ name: 'Xăng', amount: 5, kind: 'allowance' }] }).ok);
    assert.equal(parseAdjustments([{ type: 'x', name: 'a', amount: 1 }]).ok, false); assert.ok(parseAdjustments([{ type: 'bonus', name: 'a', amount: 1 }]).ok);
  });
});
