// Kiểm thử Hồ sơ cá nhân & Tùy chọn: chỉ sửa được trường cho phép, số liệu công việc của chính mình, lọc loại thông báo đã tắt.
import { beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { Timestamp } from 'firebase-admin/firestore';
import { FakeDb } from './testing/fake-firestore';
import type { Ctx } from './auth';
import { HttpError } from './errors';

let fake = new FakeDb(); const authUpdates: unknown[] = [];
mock.module('./firebase-admin', { namedExports: { adminDb: () => fake, adminAuth: () => ({ updateUser: async (...a: unknown[]) => { authUpdates.push(a); } }) } });
let M: typeof import('./me');

const me: Ctx = { uid: 'u1', name: 'Tên u1', role: 'sales', orgId: 'org1', departmentId: 'dA', branchId: null };
const NOW = Date.parse('2026-12-08T09:00:00+07:00'), H = 3_600_000;
const fails = (p: Promise<unknown>, status: number) => assert.rejects(p, (e: unknown) => e instanceof HttpError && e.status === status);

beforeEach(async () => {
  fake = new FakeDb(); authUpdates.length = 0; M = await import('./me');
  fake.data.set('users/u1', { organizationId: 'org1', status: 'active', role: 'sales', displayName: 'Tên u1', email: 'u1@x.vn', departmentId: 'dA', position: 'NV', phoneNumber: null, avatarUrl: null });
  fake.data.set('departments/dA', { organizationId: 'org1', name: 'Phòng A' });
});

describe('Hồ sơ cá nhân', () => {
  it('getMe: hồ sơ, tên phòng ban, tùy chọn mặc định', async () => {
    const r = await M.getMe(me, NOW);
    assert.deepEqual([r.profile.displayName, r.profile.departmentName, r.profile.role, r.preferences.landing, r.preferences.notifyOff], ['Tên u1', 'Phòng A', 'sales', '/dashboard', []]);
  });
  it('số liệu: chỉ tính việc của mình, đang làm / quá hạn / hoàn thành trong tháng, bỏ việc đã xóa', async () => {
    const t = (id: string, o: Record<string, unknown>) => fake.data.set(`tasks/${id}`, { organizationId: 'org1', ownerUid: 'u1', deletedAt: null, ...o });
    t('a', { statusGroup: 'doing', deadlineAt: Timestamp.fromMillis(NOW + H) });
    t('b', { statusGroup: 'todo', deadlineAt: Timestamp.fromMillis(NOW - H) });
    t('c', { statusGroup: 'done', completedAt: Timestamp.fromMillis(NOW - 2 * H) });
    t('d', { statusGroup: 'done', completedAt: Timestamp.fromMillis(NOW - 40 * 24 * H) });
    t('e', { statusGroup: 'doing', deletedAt: Timestamp.fromMillis(NOW) });
    t('f', { statusGroup: 'doing', ownerUid: 'other', deadlineAt: Timestamp.fromMillis(NOW - H) });
    const s = (await M.getMe(me, NOW)).stats; assert.deepEqual([s.open, s.overdue, s.doneThisMonth], [2, 1, 1]);
  });
  it('updateMe: lưu họ tên, SĐT, tùy chọn; bỏ qua vai trò / phòng ban gửi kèm', async () => {
    await M.updateMe(me, { displayName: 'Nguyễn Văn A', phoneNumber: '0912 345 678', role: 'super_admin', departmentId: 'dZ', preferences: { notifyOff: ['care'], calendarView: 'week', calendarMineOnly: false, landing: '/tasks', sidebarCollapsed: true } });
    const u = fake.data.get('users/u1')!;
    assert.deepEqual([u.displayName, u.phoneNumber, u.role, u.departmentId], ['Nguyễn Văn A', '0912 345 678', 'sales', 'dA']);
    assert.deepEqual((u.preferences as { notifyOff: string[] }).notifyOff, ['care']);
    assert.equal(authUpdates.length, 1);
    assert.ok(fake.docsIn('userAudit').length >= 1);
  });
  it('updateMe: dữ liệu sai → 400; chỉ gửi vai trò → 400', async () => {
    await fails(M.updateMe(me, { displayName: 'A' }), 400); await fails(M.updateMe(me, { role: 'director' }), 400);
    await fails(M.updateMe(me, { avatarUrl: 'https://evil.example/x.png' }), 400);
    await fails(M.updateMe(me, { preferences: { notifyOff: [], calendarView: 'month', calendarMineOnly: true, landing: 'https://evil.example', sidebarCollapsed: false } }), 400);
  });
  it('ảnh đại diện: lưu và gỡ', async () => {
    await M.updateMe(me, { avatarUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ' }); assert.ok(String(fake.data.get('users/u1')!.avatarUrl).startsWith('data:image/jpeg'));
    await M.updateMe(me, { avatarUrl: null }); assert.equal(fake.data.get('users/u1')!.avatarUrl, null);
  });
});
