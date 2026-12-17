// Kiểm thử thao tác Lead: chuẩn hóa SĐT, chống trùng, phạm vi quyền, sửa / xóa / giao lại, lịch sử chăm sóc, phòng ban khi chuyển đổi
import { beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDb } from './testing/fake-firestore';
import type { Ctx } from './auth';
import { HttpError } from './errors';

let fake = new FakeDb();
mock.module('./firebase-admin', { namedExports: { adminDb: () => fake, adminAuth: () => { throw new Error('không dùng'); } } });
let L: typeof import('./leads');
const ctx = (uid: string, role: string, departmentId: string | null = null): Ctx => ({ uid, name: uid, role, orgId: 'org1', departmentId, branchId: null });
const dir = ctx('dir', 'director'), mgrA = ctx('mgrA', 'manager', 'dA'), mgrB = ctx('mgrB', 'manager', 'dB'), saleA = ctx('saleA', 'sales', 'dA'), saleB = ctx('saleB', 'sales', 'dB'), acc = ctx('acc', 'accountant');
const fails = (p: Promise<unknown>, status: number) => assert.rejects(p, (e: unknown) => e instanceof HttpError && e.status === status);
let n = 0; const rid = () => `request-${String(++n).padStart(12, '0')}`;
const input = (o: Record<string, unknown> = {}) => ({ name: 'Cty A', contactName: 'An', phone: '090 123 4567', email: '', requestId: rid(), ...o });
const get = (path: string) => fake.data.get(path)!;
const make = async (c = saleA, o: Record<string, unknown> = {}) => (await L.createLead(c, input(o))).id;
const stamp = (id: string) => get(`leads/${id}`).updatedAt.toMillis();
const qualify = async (id: string) => { await L.setLeadStatus(saleA, id, { status: 'contacting' }); await L.setLeadStatus(saleA, id, { status: 'qualified' }); };

beforeEach(async () => {
  fake = new FakeDb(); L = await import('./leads');
  for (const [uid, role, departmentId] of [['saleA', 'sales', 'dA'], ['saleB', 'sales', 'dB'], ['mgrA', 'manager', 'dA'], ['acc', 'accountant', null]] as const)
    fake.data.set(`users/${uid}`, { organizationId: 'org1', displayName: uid, role, departmentId, status: 'active' });
});

describe('tiếp nhận và sửa Lead', () => {
  it('chuẩn hóa SĐT / email; trùng dù gõ khác kiểu; gửi lại cùng yêu cầu không tạo thêm', async () => {
    const req = input({ email: 'A@X.vn' }), a = await L.createLead(saleA, req), again = await L.createLead(saleA, req);
    assert.equal(a.id, again.id); assert.equal(get(`leads/${a.id}`).phone, '0901234567'); assert.equal(get(`leads/${a.id}`).email, 'a@x.vn'); assert.equal(get(`leads/${a.id}`).departmentId, 'dA');
    await fails(L.createLead(saleB, input({ phone: '+84 901.234.567' })), 409);
    await L.createLead(saleB, input({ phone: '+84 901.234.567', allowDuplicate: true }));
  });
  it('trùng với khách hàng đã có; SĐT sai và thiếu liên hệ bị từ chối', async () => {
    fake.data.set('customers/k1', { organizationId: 'org1', code: 'KH00001', name: 'Cũ', phone: '0912 000 111', email: '', deletedAt: null });
    await fails(L.createLead(saleA, input({ phone: '0912000111' })), 409);
    await fails(L.createLead(saleA, input({ phone: '123' })), 400);
    await fails(L.createLead(saleA, input({ phone: '' })), 400);
    await fails(L.createLead(acc, input()), 403);
  });
  it('sửa: ghi lịch sử; người ngoài phạm vi không thấy; dữ liệu cũ bị từ chối', async () => {
    const id = await make();
    await fails(L.updateLead(saleB, id, { ...input(), expectedUpdatedAt: stamp(id) }), 404);
    const before = stamp(id);
    await L.updateLead(saleA, id, { ...input({ name: 'Cty Mới' }), expectedUpdatedAt: before });
    assert.equal(get(`leads/${id}`).name, 'Cty Mới');
    await fails(L.updateLead(saleA, id, { ...input({ name: 'Ghi đè' }), expectedUpdatedAt: before }), 409);
    const h = (await L.listLeadHistory(saleA, id)).items; assert.equal(h[0].type, 'updated'); assert.equal(h[0].changes[0].to, 'Cty Mới');
  });
});

describe('giao lại, xóa, chăm sóc', () => {
  it('nhân viên không giao / xóa được; trưởng phòng chỉ giao trong phòng', async () => {
    const id = await make();
    await fails(L.assignLead(saleA, id, { ownerUid: 'saleB' }), 403); await fails(L.deleteLead(saleA, id), 403);
    await fails(L.assignLead(mgrA, id, { ownerUid: 'saleB' }), 403); await fails(L.assignLead(dir, id, { ownerUid: 'acc' }), 403);
    await fails(L.deleteLead(mgrB, id), 404);
    await L.assignLead(dir, id, { ownerUid: 'saleB', note: 'đổi địa bàn' });
    assert.equal(get(`leads/${id}`).ownerUid, 'saleB'); assert.equal(get(`leads/${id}`).departmentId, 'dB');
    await fails(L.listLeadHistory(saleA, id), 404);
  });
  it('xóa mềm, sau đó không còn truy cập được', async () => {
    const id = await make(); await L.deleteLead(mgrA, id);
    assert.ok(get(`leads/${id}`).deletedAt); await fails(L.listLeadHistory(dir, id), 404);
  });
  it('thêm chăm sóc: gửi lại không nhân đôi; loại lạ / nội dung rỗng bị từ chối', async () => {
    const id = await make(), req = { type: 'call', content: 'Đã gọi', requestId: rid() };
    await L.addLeadCare(saleA, id, req); await L.addLeadCare(saleA, id, req);
    assert.equal((await L.listLeadHistory(saleA, id)).items.filter(x => x.type === 'call').length, 1);
    await fails(L.addLeadCare(saleA, id, { ...req, type: 'toString' }), 400); await fails(L.addLeadCare(saleA, id, { ...req, content: ' ' }), 400);
  });
});

describe('chuyển đổi', () => {
  it('giám đốc bấm chuyển đổi: khách hàng vẫn thuộc phòng của người phụ trách', async () => {
    const id = await make(); await fails(L.convertLead(dir, id, {}), 409); await qualify(id);
    const r = await L.convertLead(dir, id, {}) as { customerId: string };
    const cust = get(`customers/${r.customerId}`); assert.equal(cust.departmentId, 'dA'); assert.equal(cust.ownerUid, 'saleA'); assert.equal(cust.phone, '0901234567');
    assert.equal([...fake.data.keys()].filter(k => k.startsWith('contacts/')).length, 1);
    await fails(L.convertLead(dir, id, {}), 409); await fails(L.deleteLead(dir, id), 409);
  });
  it('khách đã tồn tại: trả về để liên kết; không liên kết vào khách ngoài phạm vi', async () => {
    const id = await make(); await qualify(id);
    fake.data.set('customers/k1', { organizationId: 'org1', code: 'KH00001', name: 'Cũ', phone: '0901.234.567', ownerUid: 'saleB', departmentId: 'dB', deletedAt: null });
    const r = await L.convertLead(saleA, id, {}) as { duplicate: { id: string } }; assert.equal(r.duplicate.id, 'k1');
    await fails(L.convertLead(saleA, id, { existingId: 'k1' }), 403);
    await L.convertLead(dir, id, { existingId: 'k1' }); assert.equal(get(`leads/${id}`).convertedCustomerId, 'k1');
  });
});
