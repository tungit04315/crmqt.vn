import { beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDb } from './testing/fake-firestore';
import type { Ctx } from './auth';
import { HttpError } from './errors';
import { DEFAULT_SETTINGS } from '../payroll-core';

let fake = new FakeDb();
mock.module('./firebase-admin', { namedExports: { adminDb: () => fake, adminAuth: () => { throw new Error('không dùng'); } } });
let P: typeof import('./payroll');
const ctx = (uid: string, role: string): Ctx => ({ uid, name: uid, role, orgId: 'org1', departmentId: null, branchId: 'b1' });
const dir = ctx('dir', 'director'), acc = ctx('acc', 'accountant'), sale = ctx('sale', 'sales');
const fails = (p: Promise<unknown>, status: number) => assert.rejects(p, (e: unknown) => e instanceof HttpError && e.status === status);
const att = (e: string, date: string, units: number) => fake.data.set(`attendance/org1_${e}_${date}`, { organizationId: 'org1', employeeId: e, date, month: date.slice(0, 7), units });

beforeEach(async () => {
  fake = new FakeDb(); P = await import('./payroll'); P.deps.now = () => Date.parse('2026-12-14T10:00:00+07:00');
  fake.data.set('payrollSettings/org1', { settings: { ...DEFAULT_SETTINGS, standardDays: { mode: 'fixed', fixed: 26 }, payday: 5 } });
  fake.data.set('employees/e1', { organizationId: 'org1', code: 'NV0001', fullName: 'An', uid: 'sale', kind: 'staff', workStatus: 'working' });
  fake.data.set('employees/e2', { organizationId: 'org1', code: 'NV0002', fullName: 'CTV Bình', kind: 'collaborator', workStatus: 'working' });
  fake.data.set('employees/e3', { organizationId: 'org1', code: 'NV0003', fullName: 'Đã nghỉ', kind: 'staff', workStatus: 'resigned', endDate: '2026-06-30' });
  for (let i = 1; i <= 13; i++) att('e1', `2026-11-${String(i).padStart(2, '0')}`, 1);
});
const setup = async () => { await P.saveProfile(dir, 'e1', { payBasis: 'attendance', rates: [{ from: '2026-01-01', amount: 10_400_000 }], items: [{ kind: 'allowance', name: 'Ăn trưa', amount: 400_000 }, { kind: 'deduction', name: 'BHXH', amount: 500_000 }] }); await P.saveProfile(dir, 'e2', { payBasis: 'fixed', rates: [{ from: '2026-01-01', amount: 3_000_000 }], items: [] }); };

describe('bảng lương', () => {
  it('hồ sơ lương: chỉ Giám đốc sửa; Kế toán xem', async () => { await fails(P.saveProfile(acc, 'e1', { rates: [], items: [] }), 403); await setup(); assert.equal((await P.getProfile(acc, 'e1')).profile.rates[0].amount, 10_400_000); await fails(P.getProfile(sale, 'e1'), 403); });
  it('tính kỳ lương: ngày công từ chấm công, cộng tác viên lương cố định, bỏ người đã nghỉ, cảnh báo chưa có hồ sơ lương', async () => {
    await setup(); await P.calculate(acc, '2026-11'); const r = await P.getPeriod(acc, '2026-11');
    assert.equal(r.lines.length, 2); const a = r.lines.find(l => l.employeeId === 'e1')!, b = r.lines.find(l => l.employeeId === 'e2')!;
    assert.equal(a.workedDays, 13); assert.equal(a.baseSalary, 5_200_000); assert.equal(a.net, 5_200_000 + 400_000 - 500_000); assert.equal(b.baseSalary, 3_000_000);
    assert.equal(r.period!.payDate, '2026-12-05'); assert.equal(r.period!.net, a.net + b.net);
  });
  it('không tính cho tháng chưa tới', async () => fails(P.calculate(acc, '2027-01'), 400));
  it('thưởng / khấu trừ nhập tay được giữ khi tính lại; sửa công thủ công; bỏ sửa thì quay về công chấm', async () => {
    await setup(); await P.calculate(acc, '2026-11'); const id = 'org1_2026-11_e1';
    await P.updateLine(acc, id, { adjustments: [{ type: 'bonus', name: 'Thưởng', amount: 1_000_000 }, { type: 'deduction', name: 'Phạt', amount: 200_000 }], workedOverride: 26 });
    let l = (await P.getPeriod(acc, '2026-11')).lines.find(x => x.employeeId === 'e1')!; assert.equal(l.baseSalary, 10_400_000); assert.equal(l.net, 10_400_000 + 400_000 + 1_000_000 - 500_000 - 200_000);
    await P.calculate(acc, '2026-11'); l = (await P.getPeriod(acc, '2026-11')).lines.find(x => x.employeeId === 'e1')!; assert.equal(l.adjustments.length, 2); assert.equal(l.workedDays, 26);
    await P.updateLine(acc, id, { workedOverride: null }); assert.equal((await P.getPeriod(acc, '2026-11')).lines.find(x => x.employeeId === 'e1')!.workedDays, 13);
  });
  it('luồng duyệt: Kế toán trình, chỉ Giám đốc duyệt; khóa sau khi trình; trả về để sửa; chi sau khi duyệt', async () => {
    await setup(); await P.calculate(acc, '2026-11');
    await fails(P.transition(acc, '2026-11', 'approve'), 403); await fails(P.transition(acc, '2026-11', 'pay'), 409);
    await P.transition(acc, '2026-11', 'submit'); await fails(P.calculate(acc, '2026-11'), 409); await fails(P.updateLine(acc, 'org1_2026-11_e1', { note: 'x' }), 409);
    await fails(P.transition(acc, '2026-11', 'approve'), 403); await P.transition(dir, '2026-11', 'reject'); await P.updateLine(acc, 'org1_2026-11_e1', { note: 'ok' });
    await P.transition(acc, '2026-11', 'submit'); await P.transition(dir, '2026-11', 'approve'); await P.transition(acc, '2026-11', 'pay');
    assert.equal((await P.getPeriod(acc, '2026-11')).period!.status, 'paid'); await fails(P.transition(dir, '2026-11', 'reject'), 409);
  });
  it('phiếu lương: nhân viên chỉ thấy của mình và chỉ sau khi duyệt', async () => {
    await setup(); await P.calculate(acc, '2026-11'); assert.equal((await P.myPayslips(sale)).items.length, 0);
    await P.transition(acc, '2026-11', 'submit'); await P.transition(dir, '2026-11', 'approve');
    const m = await P.myPayslips(sale); assert.equal(m.items.length, 1); assert.equal(m.items[0].employeeId, 'e1'); await fails(P.getPeriod(sale, '2026-11'), 403);
  });
});

describe('hoa hồng trong bảng lương', () => {
  it('tự tính từ hợp đồng + khoản thu, chia nhiều người (kể cả CTV), đưa vào thực lĩnh', async () => {
    await setup();
    fake.data.set('payrollSettings/org1', { settings: { ...DEFAULT_SETTINGS, standardDays: { mode: 'fixed', fixed: 26 }, commission: { method: 'whole', tiers: [{ from: 0, rate: 10 }], byKind: { web: null, seo: null, tick: null }, onSignPercent: 50 } } });
    fake.data.set('contracts/k1', { organizationId: 'org1', code: 'HD1', status: 'active', value: 20_000_000, signedDate: '2026-11-10', ownerUid: 'sale', docKind: 'seo' });
    await P.calculate(acc, '2026-11'); let l = (await P.getPeriod(acc, '2026-11')).lines;
    assert.equal(l.find(x => x.employeeId === 'e1')!.commission, 1_000_000); // 50% × 20tr × 10%
    const C = await import('./commission'); await C.saveSplits(acc, 'k1', { shares: [{ employeeId: 'e1', percent: 60 }, { employeeId: 'e2', percent: 40 }] });
    await P.calculate(acc, '2026-11'); l = (await P.getPeriod(acc, '2026-11')).lines;
    assert.equal(l.find(x => x.employeeId === 'e1')!.commission, 600_000); assert.equal(l.find(x => x.employeeId === 'e2')!.commission, 400_000); assert.equal(l.find(x => x.employeeId === 'e2')!.net, 3_000_000 + 400_000);
    fake.data.set('receivablePayments/p1', { organizationId: 'org1', contractId: 'k1', amount: 20_000_000, paidDate: '2026-12-02', voided: false });
    P.deps.now = () => Date.parse('2026-12-20T10:00:00+07:00'); await P.calculate(acc, '2026-12'); assert.equal((await P.getPeriod(acc, '2026-12')).lines.find(x => x.employeeId === 'e1')!.commission, 600_000);
    fake.data.set('receivablePayments/p1', { organizationId: 'org1', contractId: 'k1', amount: 20_000_000, paidDate: '2026-12-02', voided: true });
    await P.calculate(acc, '2026-12'); assert.equal((await P.getPeriod(acc, '2026-12')).lines.find(x => x.employeeId === 'e1')!.commission, 0);
    await fails(C.saveSplits(sale, 'k1', { shares: [] }), 403); await fails(C.saveSplits(acc, 'k1', { shares: [{ employeeId: 'e1', percent: 50 }] }), 400);
  });
});

describe('xuất file lương', () => {
  it('chỉ xuất sau khi duyệt; file ngân hàng giải mã số tài khoản, ghi nhật ký, cảnh báo thiếu thông tin; phân quyền', async () => {
    process.env.HR_ENCRYPTION_KEY = 'test-key-0123456789abcdef'; const { encryptField } = await import('./field-crypto'), X = await import('./payroll-export');
    await setup(); fake.data.set('employees/e1', { ...fake.data.get('employees/e1')!, bankBin: '970436', accountHolder: 'NGUYEN VAN AN', accountEnc: encryptField('0011223344') });
    await P.calculate(acc, '2026-11'); await assert.rejects(X.exportPeriod(acc, '2026-11', 'bank'), (e: unknown) => e instanceof HttpError && e.status === 409);
    await P.transition(acc, '2026-11', 'submit'); await P.transition(dir, '2026-11', 'approve');
    const bank = await (await X.exportPeriod(acc, '2026-11', 'bank')).text();
    assert.ok(bank.includes('="0011223344"')); assert.ok(bank.includes('NGUYEN VAN AN')); assert.ok(bank.includes('THIẾU THÔNG TIN NGÂN HÀNG')); assert.ok(bank.includes('LUONG THANG 11/2026 AN'));
    assert.ok([...fake.data.keys()].some(k => k.startsWith('hrAudit/') && (fake.data.get(k) as { action?: string }).action === 'payroll-export-bank'));
    assert.ok((await (await X.exportPeriod(dir, '2026-11', 'payroll')).text()).includes('BẢNG LƯƠNG THÁNG 11/2026'));
    await assert.rejects(X.exportPeriod(sale, '2026-11', 'bank'), (e: unknown) => e instanceof HttpError && e.status === 403);
  });
});
