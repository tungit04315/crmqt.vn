// Kiểm thử quản lý tài khoản & phòng ban: phân quyền người thao tác, đổi vai trò, khóa/mở, bảo vệ quản trị cuối cùng, tách tổ chức, hoàn tác khi lỗi.
import { beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDb } from './testing/fake-firestore';
import type { Ctx } from './auth';
import { HttpError } from './errors';

let fake = new FakeDb();
mock.module('./firebase-admin', { namedExports: { adminDb: () => fake, adminAuth: () => { throw new Error('không dùng'); } } });
let U: typeof import('./users');

const ctx = (uid: string, role: string, org = 'org1'): Ctx => ({ uid, name: uid, role, orgId: org, departmentId: null, branchId: null });
const admin = ctx('adm', 'super_admin'), dir = ctx('dir', 'director'), sales = ctx('s1', 'sales');
const calls: string[] = []; let nextUid = 0, failUserWrite = false, existing = new Set<string>();
const fakeAuth = {
  async createUser(p: { email: string }) { if (existing.has(p.email)) throw Object.assign(new Error('x'), { code: 'auth/email-already-exists' }); calls.push('create:' + p.email); return { uid: `new${++nextUid}` }; },
  async updateUser(uid: string, p: { disabled?: boolean }) { if (p.disabled !== undefined) calls.push(`disabled:${uid}:${p.disabled}`); },
  async deleteUser(uid: string) { calls.push('delete:' + uid); },
  async revokeRefreshTokens(uid: string) { calls.push('revoke:' + uid); },
  async generatePasswordResetLink(email: string) { return `https://link/${email}`; },
};
const sent: string[] = [];
const err = (status: number) => (e: unknown) => e instanceof HttpError && e.status === status;
const put = (id: string, o: Record<string, unknown>) => fake.data.set(`users/${id}`, { organizationId: 'org1', email: `${id}@x.vn`, displayName: id, status: 'active', departmentId: null, ...o });
const body = { email: 'Moi@X.vn', displayName: 'Nhân viên Mới', role: 'sales', departmentId: 'dA' };

beforeEach(async () => {
  fake = new FakeDb(); calls.length = 0; sent.length = 0; nextUid = 0; failUserWrite = false; existing = new Set();
  U = await import('./users');
  U.deps.auth = () => fakeAuth as never; U.deps.mailer = () => ({ send: async (m: { to: string }) => { sent.push(m.to); return { id: '1' }; } });
  fake.data.set('departments/dA', { organizationId: 'org1', name: 'Phòng A' }); fake.data.set('departments/dX', { organizationId: 'org2', name: 'Khác' });
  put('adm', { role: 'super_admin' }); put('dir', { role: 'director' }); put('s1', { role: 'sales', departmentId: 'dA' });
  fake.data.set('users/o2', { organizationId: 'org2', email: 'o2@x.vn', role: 'sales', status: 'active' });
});

describe('Danh sách', () => {
  it('chỉ Quản trị/Giám đốc xem được; chỉ thấy tổ chức mình; Giám đốc không được gán Quản trị viên', async () => {
    await assert.rejects(U.listUsers(sales), err(403));
    const r = await U.listUsers(dir);
    assert.deepEqual(r.users.map(u => u.uid).sort(), ['adm', 'dir', 's1']);
    assert.equal(r.users.find(u => u.uid === 'adm')!.editable, false); assert.equal(r.users.find(u => u.uid === 'dir')!.editable, false);
    assert.ok(!r.roles.some(x => x.value === 'super_admin'));
    assert.ok((await U.listUsers(admin)).roles.some(x => x.value === 'super_admin'));
  });
});
describe('Tạo tài khoản', () => {
  it('tạo Auth + hồ sơ + nhật ký, gửi liên kết đặt mật khẩu', async () => {
    const r = await U.createUser(admin, body);
    assert.equal(r.uid, 'new1'); assert.equal(r.setupLink, 'https://link/moi@x.vn'); assert.equal(r.emailed, true); assert.deepEqual(sent, ['moi@x.vn']);
    const u = fake.data.get('users/new1')!; assert.equal(u.role, 'sales'); assert.equal(u.organizationId, 'org1'); assert.equal(u.status, 'active');
    assert.ok([...fake.data.keys()].some(k => k.startsWith('userAudit/')));
  });
  it('từ chối: không đủ quyền, role không được gán, email trùng, phòng ban sai tổ chức, thiếu phòng ban', async () => {
    await assert.rejects(U.createUser(sales, body), err(403));
    await assert.rejects(U.createUser(dir, { ...body, role: 'super_admin', departmentId: null }), err(403));
    await U.createUser(admin, body); await assert.rejects(U.createUser(admin, body), err(409)); // trùng trong hồ sơ
    existing.add('khac@x.vn'); await assert.rejects(U.createUser(admin, { ...body, email: 'khac@x.vn' }), err(409)); // trùng bên Auth
    await assert.rejects(U.createUser(admin, { ...body, email: 'a@x.vn', departmentId: 'dX' }), err(400));
    await assert.rejects(U.createUser(admin, { ...body, email: 'b@x.vn', departmentId: '' }), err(400));
    await assert.rejects(U.createUser(admin, { ...body, email: 'sai' }), err(400));
  });
  it('ghi hồ sơ lỗi → xóa tài khoản Auth vừa tạo (không mồ côi)', async () => {
    const orig = fake.doc.bind(fake); fake.doc = ((p: string) => { const d = orig(p); if (p.startsWith('users/new')) d.set = async () => { throw new Error('boom'); }; return d; }) as never;
    await assert.rejects(U.createUser(admin, body)); assert.ok(calls.includes('delete:new1'));
  });
  it('gửi email lỗi vẫn tạo xong và trả liên kết để gửi tay', async () => {
    U.deps.mailer = () => ({ send: async () => { throw new Error('smtp'); } });
    const r = await U.createUser(admin, body); assert.equal(r.emailed, false); assert.ok(r.setupLink);
  });
});
describe('Sửa tài khoản', () => {
  it('đổi vai trò + phòng ban: ghi nhật ký và buộc đăng nhập lại', async () => {
    fake.data.set('departments/dB', { organizationId: 'org1', name: 'B' });
    await U.updateUser(admin, 's1', { role: 'manager', departmentId: 'dB' });
    assert.equal(fake.data.get('users/s1')!.role, 'manager'); assert.ok(calls.includes('revoke:s1'));
    const log = [...fake.data].find(([k]) => k.startsWith('userAudit/'))![1]; assert.deepEqual((log.detail as Record<string, { to: unknown }>).role.to, 'manager');
  });
  it('khóa → vô hiệu hóa đăng nhập + thu hồi phiên; mở lại → bật', async () => {
    await U.updateUser(dir, 's1', { status: 'suspended' }); assert.ok(calls.includes('disabled:s1:true') && calls.includes('revoke:s1'));
    await U.updateUser(dir, 's1', { status: 'active' }); assert.ok(calls.includes('disabled:s1:false'));
  });
  it('Giám đốc không sửa được Quản trị viên; không tự đổi vai trò/khóa chính mình; không sửa tổ chức khác', async () => {
    await assert.rejects(U.updateUser(dir, 'adm', { status: 'suspended' }), err(403));
    await assert.rejects(U.updateUser(admin, 'adm', { role: 'sales', departmentId: 'dA' }), err(403));
    await assert.rejects(U.updateUser(admin, 'adm', { status: 'suspended' }), err(403));
    await U.updateUser(admin, 'adm', { displayName: 'Tên mới' }); // tự sửa tên được
    await assert.rejects(U.updateUser(admin, 'o2', { displayName: 'Hack' }), err(404));
    await assert.rejects(U.updateUser(sales, 's1', { displayName: 'Hack' }), err(403));
  });
  it('vai trò cần phòng ban → bắt buộc', async () => { await assert.rejects(U.updateUser(admin, 'dir', { role: 'manager' }), err(400)); });
  it('đặt lại mật khẩu: trả liên kết, kiểm tra quyền', async () => {
    assert.equal((await U.resetLink(admin, 's1')).setupLink, 'https://link/s1@x.vn'); await assert.rejects(U.resetLink(sales, 's1'), err(403)); await assert.rejects(U.resetLink(dir, 'adm'), err(403));
  });
});
describe('Phòng ban', () => {
  it('tạo / đổi tên / xóa; không trùng tên; không xóa khi còn nhân viên; tách tổ chức', async () => {
    const { id } = await U.createDepartment(dir, { name: '  Kinh   doanh ' });
    assert.equal(fake.data.get(`departments/${id}`)!.name, 'Kinh doanh');
    await assert.rejects(U.createDepartment(dir, { name: 'kinh doanh' }), err(409));
    await U.renameDepartment(dir, id, { name: 'Kinh doanh 2' }); await assert.rejects(U.renameDepartment(dir, 'dX', { name: 'Zz' }), err(404));
    await assert.rejects(U.deleteDepartment(dir, 'dA'), err(409)); // s1 thuộc dA
    await U.deleteDepartment(dir, id); assert.equal(fake.data.has(`departments/${id}`), false);
    await assert.rejects(U.createDepartment(sales, { name: 'Abc' }), err(403));
    const l = await U.listDepartments(sales); assert.deepEqual(l.departments.map(d => [d.id, d.members]), [['dA', 1]]); assert.equal(l.can.edit, false);
  });
});
