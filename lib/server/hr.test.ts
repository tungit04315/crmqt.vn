// Kiểm thử hồ sơ nhân sự: phân quyền, mã hóa số nhạy cảm, nhật ký xem, cộng tác viên không tài khoản
import { beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDb } from './testing/fake-firestore';
import type { Ctx } from './auth';
import { HttpError } from './errors';

let fake = new FakeDb();
mock.module('./firebase-admin', { namedExports: { adminDb: () => fake, adminAuth: () => { throw new Error('không dùng'); } } });
let H: typeof import('./hr');
process.env.HR_ENCRYPTION_KEY = 'test-key-0123456789abcdef';

const ctx = (uid: string, role: string, departmentId: string | null = null): Ctx => ({ uid, name: `Tên ${uid}`, role, orgId: 'org1', departmentId, branchId: 'b1' });
const dir = ctx('dir', 'director'), acc = ctx('acc', 'accountant'), mgr = ctx('mgr', 'manager', 'dA'), sale = ctx('sale', 'sales', 'dA'), other = ctx('other', 'sales', 'dB');
let n = 0; const rid = () => `req-${String(++n).padStart(12, '0')}`;
const fails = (p: Promise<unknown>, status: number) => assert.rejects(p, (e: unknown) => e instanceof HttpError && e.status === status);

beforeEach(async () => {
  fake = new FakeDb(); H = await import('./hr');
  for (const [u, role, dep] of [['dir', 'director', null], ['acc', 'accountant', null], ['mgr', 'manager', 'dA'], ['sale', 'sales', 'dA'], ['other', 'sales', 'dB']] as const) fake.data.set(`users/${u}`, { organizationId: 'org1', status: 'active', role, departmentId: dep, displayName: u });
  fake.data.set('departments/dA', { organizationId: 'org1', name: 'Kinh doanh' }); fake.data.set('departments/dB', { organizationId: 'org1', name: 'Vận hành' });
});
const mk = async (extra: Record<string, unknown> = {}) => (await H.createEmployee(dir, { requestId: rid(), fullName: 'Nguyễn An', departmentId: 'dA', uid: 'sale', bankBin: '970436', account: '0011223344', cccd: '012345678901', ...extra })).id;

describe('hồ sơ nhân sự', () => {
  it('chỉ Giám đốc/Quản trị viên được tạo; mã NV tăng dần; lưu mã hóa, không lộ số rõ', async () => {
    await fails(H.createEmployee(acc, { requestId: rid(), fullName: 'X Y' }), 403);
    const id = await mk(), id2 = await mk({ uid: undefined, fullName: 'Trần Bình' });
    const d = fake.data.get(`employees/${id}`)!;
    assert.equal(d.code, 'NV0001'); assert.equal(fake.data.get(`employees/${id2}`)!.code, 'NV0002');
    assert.ok(!JSON.stringify(d).includes('0011223344')); assert.ok(!JSON.stringify(d).includes('012345678901')); assert.equal(d.accountLast4, '3344');
  });
  it('chống tạo trùng khi gửi lại cùng mã yêu cầu', async () => { const r = rid(); const a = await H.createEmployee(dir, { requestId: r, fullName: 'An An' }), b = await H.createEmployee(dir, { requestId: r, fullName: 'An An' }); assert.equal(a.id, b.id); });
  it('cộng tác viên không có tài khoản CRM; một tài khoản chỉ gắn một hồ sơ', async () => {
    await fails(H.createEmployee(dir, { requestId: rid(), fullName: 'CTV Một', kind: 'collaborator', uid: 'sale' }), 400);
    const ok = await H.createEmployee(dir, { requestId: rid(), fullName: 'CTV Một', kind: 'collaborator' }); assert.ok(ok.id);
    await mk(); await fails(mk(), 409);
  });
  it('phạm vi xem: kế toán thấy ngân hàng (che), trưởng phòng chỉ thấy phòng mình và không thấy chi tiết, nhân viên chỉ thấy mình', async () => {
    const id = await mk(), other_ = await mk({ uid: 'other', fullName: 'Lê Cường', departmentId: 'dB' });
    const a = await H.listEmployees(acc); assert.equal(a.items.length, 2); assert.equal(a.items.find(e => e.id === id)!.detail!.accountMasked, '••••3344');
    const m = await H.listEmployees(mgr); assert.deepEqual(m.items.map(e => e.id), [id]); assert.equal(m.items[0].detail, undefined);
    const s = await H.listEmployees(sale); assert.deepEqual(s.items.map(e => e.id), [id]); assert.ok(s.items[0].detail);
    await fails(H.getEmployee(sale, other_), 404); await fails(H.getEmployee(other, id), 404);
  });
  it('xem số đầy đủ: ghi nhật ký; kế toán chỉ xem được số tài khoản, không xem CCCD; người khác bị chặn', async () => {
    const id = await mk();
    assert.equal((await H.revealField(acc, id, 'account')).value, '0011223344'); assert.equal((await H.revealField(dir, id, 'cccd')).value, '012345678901'); assert.equal((await H.revealField(sale, id, 'account')).value, '0011223344');
    await fails(H.revealField(acc, id, 'cccd'), 403); await fails(H.revealField(mgr, id, 'account'), 403); await fails(H.revealField(other, id, 'account'), 403);
    assert.equal((await H.listAudit(dir, id)).items.filter(a => a.action === 'reveal').length, 3); await fails(H.listAudit(acc, id), 403);
  });
  it('sửa: để trống số tài khoản = giữ nguyên; đổi số ghi nhật ký (không chứa số)', async () => {
    const id = await mk();
    await H.updateEmployee(dir, id, { title: 'Trưởng nhóm' }); assert.equal((await H.revealField(dir, id, 'account')).value, '0011223344');
    await H.updateEmployee(dir, id, { account: '9998887776' }); assert.equal((await H.revealField(dir, id, 'account')).value, '9998887776');
    assert.ok(!JSON.stringify([...fake.data.entries()].filter(([k]) => k.startsWith('hrAudit/'))).includes('9998887776'));
    await fails(H.updateEmployee(acc, id, { title: 'x' }), 403);
  });
  it('khởi tạo hồ sơ từ tài khoản CRM chưa có hồ sơ', async () => { await mk(); const r = await H.importUsers(dir); assert.equal(r.created, 4); assert.equal((await H.importUsers(dir)).created, 0); });
});
