import { beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDb } from './testing/fake-firestore';
import type { Ctx } from './auth';
import { HttpError } from './errors';
import { DEFAULT_SETTINGS } from '../payroll-core';

let fake = new FakeDb();
mock.module('./firebase-admin', { namedExports: { adminDb: () => fake, adminAuth: () => { throw new Error('không dùng'); } } });
let S: typeof import('./payroll-settings');
const ctx = (role: string, org = 'org1'): Ctx => ({ uid: role, name: role, role, orgId: org, departmentId: null, branchId: 'b1' });
const fails = (p: Promise<unknown>, status: number) => assert.rejects(p, (e: unknown) => e instanceof HttpError && e.status === status);
beforeEach(async () => { fake = new FakeDb(); S = await import('./payroll-settings'); });

describe('cấu hình lương', () => {
  it('chưa lưu → trả mặc định rỗng bậc; quyền xem/sửa', async () => {
    const g = await S.getSettings(ctx('accountant')); assert.equal(g.canEdit, false); assert.equal(g.settings.commission.tiers.length, 0);
    await fails(S.getSettings(ctx('sales')), 403); await fails(S.getSettings(ctx('manager')), 403); await fails(S.saveSettings(ctx('accountant'), DEFAULT_SETTINGS), 403);
  });
  it('lưu, đọc lại, tách theo tổ chức; dữ liệu sai bị từ chối', async () => {
    const body = { ...DEFAULT_SETTINGS, payday: 10, commission: { ...DEFAULT_SETTINGS.commission, tiers: [{ from: 0, rate: 3 }, { from: 5e7, rate: 5 }] } };
    await S.saveSettings(ctx('director'), body); const g = await S.getSettings(ctx('director'));
    assert.equal(g.settings.payday, 10); assert.equal(g.settings.commission.tiers.length, 2); assert.equal((await S.getSettings(ctx('director', 'org2'))).settings.payday, DEFAULT_SETTINGS.payday);
    await fails(S.saveSettings(ctx('director'), { ...body, payday: 99 }), 400);
  });
});
