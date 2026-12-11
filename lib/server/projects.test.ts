// Kiểm thử Dự án triển khai phía máy chủ trên Firestore giả: tạo từ hợp đồng, một hợp đồng một dự án, phân quyền, trạng thái, tiến độ từ công việc.
import { beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDb } from './testing/fake-firestore';
import type { Ctx } from './auth';
import { HttpError } from './errors';

let fake = new FakeDb();
mock.module('./firebase-admin', { namedExports: { adminDb: () => fake, adminAuth: () => { throw new Error('không dùng'); } } });
let P: typeof import('./projects');

const ctx = (uid: string, role: string, departmentId: string | null = null, org = 'org1'): Ctx => ({ uid, name: `Tên ${uid}`, role, orgId: org, departmentId, branchId: 'b1' });
const dir = ctx('dir', 'director'), mgrA = ctx('mgrA', 'manager', 'dA'), mgrB = ctx('mgrB', 'manager', 'dB'), pm = ctx('pm', 'operations', 'dA'), mem = ctx('mem', 'operations', 'dA'), sale = ctx('sale', 'sales', 'dA'), stranger = ctx('str', 'operations', 'dB'), other = ctx('x', 'director', null, 'org2');
let n = 0; const rid = () => `req-${String(++n).padStart(16, '0')}`;
const fails = (p: Promise<unknown>, status: number) => assert.rejects(p, (e: unknown) => e instanceof HttpError && e.status === status);
const user = (uid: string, role: string, dept: string | null, extra: Record<string, unknown> = {}) => fake.data.set(`users/${uid}`, { organizationId: 'org1', status: 'active', role, displayName: `Tên ${uid}`, email: `${uid}@x.vn`, departmentId: dept, ...extra });
const contract = (id: string, extra: Record<string, unknown> = {}) => fake.data.set(`contracts/${id}`, { organizationId: 'org1', code: id.toUpperCase(), title: 'HĐ SEO', status: 'active', signedDate: '2026-12-01', customerId: 'c1', customerCode: 'KH1', customerName: 'Khách A', value: 1000, ownerUid: 'sale', ownerName: 'Sale', departmentId: 'dA', deletedAt: null, ...extra });
const mk = async (c: Ctx = mgrA, extra: Record<string, unknown> = {}, cid = 'k1') => (await P.createProject(c, { requestId: rid(), contractId: cid, name: 'Dự án A', managerUid: 'pm', memberUids: ['mem'], startDate: '2026-12-02', endDate: '2026-12-20', ...extra })).id;
const doc = (id: string) => fake.data.get(`projects/${id}`)!;
const task = (id: string, extra: Record<string, unknown>) => fake.data.set(`tasks/${id}`, { organizationId: 'org1', projectId: null, statusGroup: 'todo', progress: 0, deadlineAt: null, deletedAt: null, ...extra });

beforeEach(async () => {
  fake = new FakeDb(); P = await import('./projects');
  user('dir', 'director', null); user('mgrA', 'manager', 'dA'); user('mgrB', 'manager', 'dB'); user('pm', 'operations', 'dA'); user('mem', 'operations', 'dA'); user('sale', 'sales', 'dA'); user('str', 'operations', 'dB'); user('gone', 'operations', 'dA', { status: 'inactive' });
  fake.data.set('customers/c1', { organizationId: 'org1', code: 'KH1', name: 'Khách A', ownerUid: 'sale', departmentId: 'dA', deletedAt: null }); contract('k1'); contract('k2', { code: 'HD2' }); contract('k3', { status: 'pending_signature', signedDate: null });
});

describe('tạo dự án', () => {
  it('chỉ từ hợp đồng đã ký; mã DA tăng dần; ghi lịch sử; sao chép khách / hợp đồng / phụ trách', async () => {
    const a = await mk(), b = await mk(mgrA, {}, 'k2');
    assert.deepEqual([doc(a).code, doc(b).code, doc(a).status, doc(a).customerName, doc(a).contractCode, doc(a).ownerUid, doc(a).managerName, doc(a).memberUids], ['DA00001', 'DA00002', 'not_started', 'Khách A', 'K1', 'sale', 'Tên pm', ['mem']]);
    assert.equal(fake.docsIn(`projects/${a}/history`).length, 1);
    await fails(mk(mgrA, {}, 'k3'), 409);
  });
  it('mỗi hợp đồng một dự án; gửi lại cùng mã yêu cầu không tạo thêm', async () => {
    await mk(); await fails(mk(), 409);
    const r = rid(), x = await P.createProject(mgrA, { requestId: r, contractId: 'k2', name: 'B', managerUid: 'pm' }), y = await P.createProject(mgrA, { requestId: r, contractId: 'k2', name: 'B', managerUid: 'pm' });
    assert.equal(y.duplicate, true); assert.equal(x.id, y.id);
  });
  it('quyền: nhân viên / sales không tạo; trưởng phòng khác phòng không thấy hợp đồng; khác tổ chức bị chặn', async () => {
    await fails(mk(sale), 403); await fails(mk(pm), 403); await fails(mk(mgrB), 404); await fails(mk(other), 404);
    assert.ok(await mk(dir));
  });
  it('người quản lý / thành viên phải đang hoạt động; trưởng phòng chỉ chọn trong phòng mình', async () => {
    await fails(mk(mgrA, { managerUid: 'gone' }), 400); await fails(mk(mgrA, { memberUids: ['gone'] }), 400); await fails(mk(mgrA, { managerUid: 'ghost' }), 400);
    await fails(mk(mgrA, { memberUids: ['str'] }), 403); assert.ok(await mk(dir, { memberUids: ['str'] }));
  });
});

describe('xem, phạm vi, tiến độ', () => {
  it('thành viên / quản lý dự án / trưởng phòng / sales của hợp đồng xem được; người ngoài không', async () => {
    const id = await mk();
    for (const c of [pm, mem, mgrA, sale, dir]) assert.equal((await P.getProject(c, id)).project.id, id);
    await fails(P.getProject(stranger, id), 404); await fails(P.getProject(mgrB, id), 404); await fails(P.getProject(other, id), 404);
    assert.equal((await P.listProjects(mem)).items.length, 1); assert.equal((await P.listProjects(stranger)).items.length, 0);
  });
  it('tiến độ tự tính từ công việc gắn dự án (bỏ việc hủy / đã xóa)', async () => {
    const id = await mk(); task('t1', { projectId: id, statusGroup: 'done' }); task('t2', { projectId: id, statusGroup: 'doing', progress: 50 }); task('t3', { projectId: id, statusGroup: 'cancelled' });
    task('t4', { projectId: id, statusGroup: 'todo', deletedAt: new Date() }); task('t5', { projectId: 'other', statusGroup: 'done' });
    const s = (await P.getProject(mgrA, id)).project.stats; assert.deepEqual([s.total, s.done, s.progress], [2, 1, 75]);
    assert.equal((await P.listProjects(mgrA)).items[0].stats.total, 2);
  });
  it('meta: hợp đồng đã có dự án không còn trong danh sách chọn; sales không có quyền tạo', async () => {
    await mk(); const m = await P.projectMeta(mgrA); assert.deepEqual(m.contracts.map(c => c.id), ['k2']); assert.ok(m.staff.every(s => s.uid !== 'str' && s.uid !== 'gone'));
    assert.deepEqual((await P.projectMeta(sale)).contracts, []);
  });
});

describe('sửa, trạng thái, xóa', () => {
  it('quản lý dự án sửa thông tin nhưng không đổi người quản lý; xung đột phiên bản bị chặn', async () => {
    const id = await mk(), v = doc(id).version as number;
    await P.updateProject(pm, id, { version: v, name: 'Tên mới', managerUid: 'pm', memberUids: ['mem'], endDate: '2026-12-25' }); assert.equal(doc(id).name, 'Tên mới');
    await fails(P.updateProject(pm, id, { version: doc(id).version, name: 'X', managerUid: 'mem' }), 403);
    await fails(P.updateProject(pm, id, { version: v, name: 'Cũ', managerUid: 'pm' }), 409); await fails(P.updateProject(mem, id, { version: doc(id).version, name: 'Y', managerUid: 'pm' }), 403);
    await P.updateProject(mgrA, id, { version: doc(id).version, name: 'Tên mới', managerUid: 'mem' }); assert.equal(doc(id).managerUid, 'mem');
    assert.ok(fake.docsIn(`projects/${id}/history`).length >= 3);
  });
  it('vòng đời: bắt đầu → nghiệm thu → hoàn thành; ghi ngày thực tế; chỉ quản lý mở lại', async () => {
    const id = await mk(), go = (c: Ctx, status: string, note = '') => P.changeProjectStatus(c, id, { status, note, version: doc(id).version });
    await go(pm, 'in_progress'); assert.equal(doc(id).actualStartDate !== null, true);
    await fails(go(pm, 'completed'), 403); await go(pm, 'pending_acceptance'); await go(mgrA, 'completed');
    assert.deepEqual([doc(id).status, doc(id).actualEndDate !== null], ['completed', true]);
    await fails(go(pm, 'in_progress'), 403); await go(mgrA, 'in_progress'); assert.equal(doc(id).actualEndDate, null);
    await fails(P.changeProjectStatus(mgrA, id, { status: 'on_hold', version: doc(id).version }), 400);
    await fails(P.changeProjectStatus(mgrA, id, { status: 'in_progress', version: 1 }), 403);
  });
  it('hủy dự án nhả hợp đồng để lập dự án mới; không hủy được bởi quản lý dự án', async () => {
    const id = await mk(); await fails(P.changeProjectStatus(pm, id, { status: 'cancelled', note: 'x', version: doc(id).version }), 403);
    await P.changeProjectStatus(mgrA, id, { status: 'cancelled', note: 'Khách dừng', version: doc(id).version });
    const again = await mk(); assert.notEqual(again, id);
  });
  it('xóa: chỉ Quản lý trở lên, chỉ khi chưa bắt đầu / đã hủy; nhả hợp đồng', async () => {
    const id = await mk(); await fails(P.removeProject(pm, id), 403); await P.changeProjectStatus(pm, id, { status: 'in_progress', version: doc(id).version });
    await fails(P.removeProject(mgrA, id), 403); await P.changeProjectStatus(mgrA, id, { status: 'cancelled', note: 'x', version: doc(id).version });
    await P.removeProject(mgrA, id); await fails(P.getProject(mgrA, id), 404); assert.ok(await mk());
  });
});

describe('gắn công việc', () => {
  it('assertProjectForTask: chỉ dự án đang mở và người có quyền thêm việc', async () => {
    const id = await mk(); assert.equal((await P.assertProjectForTask(mem, id)).code, 'DA00001');
    await fails(P.assertProjectForTask(stranger, id), 403); await fails(P.assertProjectForTask(mem, 'nope'), 400);
    await P.changeProjectStatus(mgrA, id, { status: 'cancelled', note: 'x', version: doc(id).version }); await fails(P.assertProjectForTask(mem, id), 403);
  });
});

describe('giai đoạn & mẫu', () => {
  it('lập dự án theo mẫu: sinh giai đoạn có hạn và công việc gắn dự án, giao cho người quản lý; chạy lại không tạo trùng', async () => {
    contract('k1', { docKind: 'seo' });
    const r = await P.createProject(mgrA, { requestId: rid(), contractId: 'k1', name: 'SEO', managerUid: 'pm', startDate: '2026-12-01', endDate: '2026-12-31', useTemplate: true });
    const d = doc(r.id), tpl = (await import('../project-core')).DEFAULT_TEMPLATES.seo, nTasks = tpl.reduce((s, p) => s + p.tasks.length, 0);
    assert.equal((d.phases as unknown[]).length, tpl.length); assert.equal((d.phases as { dueDate: string }[]).at(-1)!.dueDate, '2026-12-31');
    assert.deepEqual([r.tasksCreated, r.tasksFailed], [nTasks, 0]);
    const ts = fake.docsIn('tasks').map(p => fake.data.get(p)!); assert.equal(ts.length, nTasks); assert.ok(ts.every(t => t.projectId === r.id && t.ownerUid === 'pm' && t.customerId === 'c1'));
    assert.ok(ts.some(t => t.description === `Giai đoạn: ${tpl[0].name}`));
    const s = (await P.getProject(mgrA, r.id)).project.stats; assert.equal(s.total, nTasks);
  });
  it('không dùng mẫu / hợp đồng nhập tay: không sinh giai đoạn, công việc', async () => {
    const a = await P.createProject(mgrA, { requestId: rid(), contractId: 'k1', name: 'A', managerUid: 'pm', useTemplate: true }); assert.deepEqual([a.tasksCreated, (doc(a.id).phases as unknown[]).length], [0, 0]);
    contract('k2', { docKind: 'web' }); const b = await P.createProject(mgrA, { requestId: rid(), contractId: 'k2', name: 'B', managerUid: 'pm' }); assert.equal((doc(b.id).phases as unknown[]).length, 0); assert.equal(fake.docsIn('tasks').length, 0);
  });
  it('người quản lý ở phòng khác (không giao được) → việc mẫu giao cho người lập dự án', async () => {
    contract('k1', { docKind: 'tick' }); user('far', 'operations', 'dB');
    const r = await P.createProject(dir, { requestId: rid(), contractId: 'k1', name: 'T', managerUid: 'far', useTemplate: true });
    assert.equal(r.tasksFailed, 0); assert.ok(fake.docsIn('tasks').map(p => fake.data.get(p)!).every(t => ['far', 'dir'].includes(t.ownerUid as string)));
  });
  it('cập nhật giai đoạn: quản lý dự án sửa; thành viên không; xung đột phiên bản', async () => {
    const id = await mk(), v = doc(id).version as number, ph = [{ name: 'Thiết kế', dueDate: '2026-12-10', status: 'doing' }, { name: 'Bàn giao', status: 'todo' }];
    await P.updatePhases(pm, id, { version: v, phases: ph }); assert.equal((doc(id).phases as unknown[]).length, 2);
    await fails(P.updatePhases(mem, id, { version: doc(id).version, phases: ph }), 403); await fails(P.updatePhases(pm, id, { version: v, phases: [] }), 409); await fails(P.updatePhases(pm, id, { version: doc(id).version, phases: [{ name: '' }] }), 400);
    const same = await P.updatePhases(pm, id, { version: doc(id).version, phases: doc(id).phases }); assert.equal(same.changed, false);
    const d = (await P.getProject(mem, id)).project; assert.equal(d.phases[0].name, 'Thiết kế');
  });
  it('mẫu doanh nghiệp: ai xem được, chỉ Quản trị viên / Giám đốc sửa; mẫu lưu được dùng khi lập dự án', async () => {
    await fails(P.saveTemplates(mgrA, {}), 403); await fails(P.getTemplates(sale), 403);
    const base = (await P.getTemplates(mgrA)).templates; assert.equal((await P.getTemplates(mgrA)).can.edit, false);
    await fails(P.saveTemplates(dir, { ...base, seo: [{ name: 'A', percent: 0, tasks: [] }] }), 400);
    await P.saveTemplates(dir, { ...base, seo: [{ name: 'Giai đoạn riêng', percent: 100, tasks: ['Việc riêng'] }] });
    contract('k1', { docKind: 'seo' }); const r = await P.createProject(mgrA, { requestId: rid(), contractId: 'k1', name: 'S', managerUid: 'pm', useTemplate: true });
    assert.deepEqual([(doc(r.id).phases as { name: string }[])[0].name, r.tasksCreated], ['Giai đoạn riêng', 1]);
  });
});
