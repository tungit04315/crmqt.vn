import test from 'node:test';
import assert from 'node:assert/strict';
import { overdueOf, parseProject, parseStatusChange, pcan, projectStats, contractEligible, type POwned } from './project-core';

const P: POwned = { ownerUid: 'own', departmentId: 'dA', managerUid: 'pm', memberUids: ['m1'], status: 'in_progress' };
const act = (uid: string, role: string, departmentId: string | null = null) => ({ uid, role, departmentId });

test('parseProject', () => {
  const ok = parseProject({ name: ' Dự án A ', managerUid: 'pm', memberUids: ['m1', 'm1', 'pm', ''], startDate: '2026-12-01', endDate: '2026-12-31' });
  assert.ok(ok.ok && ok.value.name === 'Dự án A' && ok.value.memberUids.join() === 'm1');
  assert.equal(parseProject({ name: '', managerUid: 'pm' }).ok, false); assert.equal(parseProject({ name: 'A', managerUid: '' }).ok, false);
  assert.equal(parseProject({ name: 'A', managerUid: 'pm', startDate: '2026-12-10', endDate: '2026-12-01' }).ok, false);
  assert.equal(parseProject({ name: 'A', managerUid: 'pm', startDate: '2026-02-30' }).ok, false);
});
test('parseStatusChange cần lý do khi tạm dừng / hủy', () => {
  assert.equal(parseStatusChange({ status: 'on_hold', version: 1 }).ok, false); assert.equal(parseStatusChange({ status: 'cancelled', note: 'x', version: 1 }).ok, true);
  assert.equal(parseStatusChange({ status: 'bad', version: 1 }).ok, false); assert.equal(parseStatusChange({ status: 'in_progress' }).ok, false);
});
test('quyền', () => {
  assert.ok(pcan.create(act('d', 'director')) && pcan.create(act('m', 'manager', 'dA')) && !pcan.create(act('s', 'sales', 'dA')) && !pcan.create(act('o', 'operations', 'dA')));
  assert.ok(pcan.view(act('m1', 'operations', 'dB'), P), 'thành viên luôn xem được'); assert.ok(!pcan.view(act('x', 'operations', 'dB'), P));
  assert.ok(pcan.view(act('own', 'sales', 'dA'), P) && pcan.view(act('mg', 'manager', 'dA'), P) && !pcan.view(act('mg', 'manager', 'dB'), P));
  assert.ok(pcan.edit(act('pm', 'operations', 'dA'), P), 'quản lý dự án sửa được'); assert.ok(!pcan.edit(act('m1', 'operations', 'dA'), P));
  assert.deepEqual(pcan.nextStatuses(act('pm', 'operations', 'dA'), P), ['on_hold', 'pending_acceptance']);
  assert.deepEqual(pcan.nextStatuses(act('mg', 'manager', 'dA'), P), ['on_hold', 'pending_acceptance', 'cancelled']);
  assert.deepEqual(pcan.nextStatuses(act('pm', 'operations', 'dA'), { ...P, status: 'completed' }), [], 'chỉ quản lý mở lại dự án đã xong');
  assert.deepEqual(pcan.nextStatuses(act('d', 'director'), { ...P, status: 'completed' }), ['in_progress']);
  assert.ok(pcan.addTask(act('m1', 'operations', 'dA'), P) && !pcan.addTask(act('m1', 'operations', 'dA'), { ...P, status: 'completed' }));
  assert.ok(!pcan.remove(act('d', 'director'), P) && pcan.remove(act('d', 'director'), { ...P, status: 'not_started' }));
});
test('projectStats', () => {
  assert.deepEqual(projectStats([]), { total: 0, done: 0, overdue: 0, progress: 0 });
  const s = projectStats([{ statusGroup: 'done', progress: 0 }, { statusGroup: 'doing', progress: 50 }, { statusGroup: 'cancelled', progress: 90 }, { statusGroup: 'todo', progress: 0, deleted: true }, { statusGroup: 'todo', progress: 0, overdue: true }]);
  assert.deepEqual(s, { total: 3, done: 1, overdue: 1, progress: 50 });
  assert.equal(projectStats([{ statusGroup: 'done', progress: 0 }, { statusGroup: 'done', progress: 0 }]).progress, 100);
  assert.equal(projectStats([{ statusGroup: 'done', progress: 0 }, { statusGroup: 'doing', progress: 100 }]).progress, 99);
});
test('overdueOf / contractEligible', () => {
  assert.deepEqual(overdueOf('in_progress', '2026-12-01', '2026-12-11'), { overdue: true, overdueDays: 10 });
  assert.deepEqual(overdueOf('completed', '2026-12-01', '2026-12-11'), { overdue: false, overdueDays: 0 }); assert.equal(overdueOf('in_progress', null, '2026-12-11').overdue, false);
  assert.ok(contractEligible({ status: 'active', signedDate: '2026-12-10' }) && !contractEligible({ status: 'pending_signature', signedDate: null }) && !contractEligible({ status: 'active', signedDate: null }));
});
