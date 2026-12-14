import { beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDb } from './testing/fake-firestore';
import type { Ctx } from './auth';
import { HttpError } from './errors';
import { DEFAULT_SETTINGS } from '../payroll-core';

let fake = new FakeDb();
mock.module('./firebase-admin', { namedExports: { adminDb: () => fake, adminAuth: () => { throw new Error('không dùng'); } } });
let A: typeof import('./attendance');
const ctx = (uid: string, role: string): Ctx => ({ uid, name: uid, role, orgId: 'org1', departmentId: null, branchId: 'b1' });
const sale = ctx('sale', 'sales'), dir = ctx('dir', 'director'), acc = ctx('acc', 'accountant'), nobody = ctx('nobody', 'sales');
const fails = (p: Promise<unknown>, status: number) => assert.rejects(p, (e: unknown) => e instanceof HttpError && e.status === status);
const T = (hhmm: string, day = '14') => Date.parse(`2026-12-${day}T${hhmm}:00+07:00`);
const at = { lat: 10.7769, lng: 106.7009 };

beforeEach(async () => {
  fake = new FakeDb(); A = await import('./attendance');
  fake.data.set('employees/e1', { organizationId: 'org1', code: 'NV0001', fullName: 'An', uid: 'sale', workStatus: 'working' });
  fake.data.set('payrollSettings/org1', { settings: { ...DEFAULT_SETTINGS, workStart: '08:00', graceMinutes: 10, office: { ...at, radiusM: 100 } } });
});
describe('chấm công phía máy chủ', () => {
  it('vào ca / ra ca: dùng giờ máy chủ, tính trễ và ngày công', async () => {
    A.deps.now = () => T('08:25'); await A.punch(sale, { type: 'in', ...at });
    A.deps.now = () => T('17:40'); await A.punch(sale, { type: 'out', ...at });
    const d = (await A.today(sale)).day!; assert.equal(d.lateMinutes, 15); assert.equal(d.units, 1); assert.equal(d.hours, 9.3); assert.equal(d.checkIn!.distanceM, 0);
  });
  it('ngoài bán kính bị chặn; thiếu vị trí bị chặn; trùng bị chặn; ra ca khi chưa vào bị chặn', async () => {
    A.deps.now = () => T('08:00');
    await fails(A.punch(sale, { type: 'in', lat: 10.79, lng: 106.7009 }), 403); await fails(A.punch(sale, { type: 'in' }), 400); await fails(A.punch(sale, { type: 'out', ...at }), 409);
    await A.punch(sale, { type: 'in', ...at }); await fails(A.punch(sale, { type: 'in', ...at }), 409);
  });
  it('người chưa có hồ sơ nhân sự không chấm công được', async () => { A.deps.now = () => T('08:00'); await fails(A.punch(nobody, { type: 'in', ...at }), 404); });
  it('bảng công: nhân viên chỉ thấy mình; kế toán thấy tổng hợp; chỉ Giám đốc sửa công (bắt buộc lý do)', async () => {
    A.deps.now = () => T('08:00'); await A.punch(sale, { type: 'in', ...at });
    const mine = await A.month(sale, { month: '2026-12' }); assert.equal(mine.days.length, 1); assert.equal(mine.all, false);
    const all = await A.month(acc, { month: '2026-12' }); assert.equal(all.summary[0].missing, 1); assert.equal(all.days.length, 0); assert.equal((await A.month(acc, { month: '2026-12', employeeId: 'e1' })).days.length, 1);
    const id = mine.days[0].id; await fails(A.adjust(acc, id, { units: 1, note: 'x' }), 403); await fails(A.adjust(dir, id, { units: 1 }), 400); await fails(A.adjust(dir, id, { units: 0.7, note: 'x' }), 400);
    await A.adjust(dir, id, { units: 1, note: 'Quên ra ca' }); assert.equal((await A.month(sale, { month: '2026-12' })).days[0].units, 1);
  });
});
