// Kiểm thử nhập / xuất Lead hàng loạt: kết quả từng dòng (thành công / trùng / lỗi), trùng với Lead & khách hàng & trong file, gửi lại lô, phân quyền, xuất theo phạm vi
import { beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { Timestamp } from 'firebase-admin/firestore';
import { FakeDb } from './testing/fake-firestore';
import type { Ctx } from './auth';
import { HttpError } from './errors';
import type { LeadRow } from '../lead-import-core';

let fake = new FakeDb();
mock.module('./firebase-admin', { namedExports: { adminDb: () => fake, adminAuth: () => { throw new Error('không dùng'); } } });
let L: typeof import('./lead-io');
const ctx = (uid: string, role: string, departmentId: string | null = null): Ctx => ({ uid, name: uid, role, orgId: 'org1', departmentId, branchId: 'b1' });
const dir = ctx('dir', 'director'), saleA = ctx('saleA', 'sales', 'dA'), saleB = ctx('saleB', 'sales', 'dB'), cs = ctx('cs', 'customer_service');
const fails = (p: Promise<unknown>, status: number) => assert.rejects(p, (e: unknown) => e instanceof HttpError && e.status === status);
const r = (line: number, o: Partial<LeadRow>) => ({ line, data: { name: `Cty ${line}`, contactName: '', phone: '', email: '', website: '', industry: '', need: '', interest: '', source: '', note: '', ownerEmail: '', ...o } });
let n = 0; const id = () => `imp-${String(++n).padStart(10, '0')}`;

beforeEach(async () => {
  fake = new FakeDb(); L = await import('./lead-io');
  fake.data.set('users/saleA', { organizationId: 'org1', email: 'a@x.vn', displayName: 'A', departmentId: 'dA', status: 'active' }); fake.data.set('users/saleB', { organizationId: 'org1', email: 'b@x.vn', displayName: 'B', departmentId: 'dB', status: 'active' });
  fake.data.set('leads/old1', { organizationId: 'org1', code: 'LD00001', name: 'Lead cũ', phone: '0901 111 222', email: '', ownerUid: 'saleB', departmentId: 'dB', status: 'new', deletedAt: null, createdAt: Timestamp.fromMillis(1) });
  fake.data.set('customers/kh1', { organizationId: 'org1', code: 'KH00001', name: 'Khách cũ', phone: '', email: 'khach@x.vn', deletedAt: null });
  fake.data.set('counters/org1_lead', { value: 1 });
});
describe('nhập Lead hàng loạt', () => {
  it('từng dòng có kết quả: thành công / trùng Lead / trùng khách hàng / lỗi; mã tăng tiếp, chuẩn hóa SĐT', async () => {
    const res = (await L.importBatch(saleA, { importId: id(), onDuplicate: 'skip', total: 5, rows: [r(2, { phone: '+84 912 345 678', email: 'N@X.vn' }), r(3, { phone: '0901111222' }), r(4, { email: 'KHACH@x.vn' }), r(5, {}), r(6, { phone: '0912.345.678' })] })).results;
    const by = (l: number) => res.find(x => x.line === l)!;
    assert.equal(by(2).status, 'created'); assert.equal(by(2).code, 'LD00002'); assert.equal(by(3).status, 'duplicate'); assert.ok(by(3).message.includes('LD00001')); assert.equal(by(4).status, 'duplicate'); assert.ok(by(4).message.includes('KH00001'));
    assert.equal(by(5).status, 'error'); assert.equal(by(6).status, 'duplicate'); assert.ok(by(6).message.includes('trong file này'));
    const doc = [...fake.data.entries()].find(([k]) => k.startsWith('leads/saleA'))![1] as Record<string, unknown>; assert.equal(doc.phone, '0912345678'); assert.equal(doc.email, 'n@x.vn'); assert.equal(doc.ownerUid, 'saleA'); assert.equal(doc.status, 'new'); assert.equal(doc.departmentId, 'dA');
  });
  it('trùng giữa các lô khác nhau của cùng một lần nhập; tùy chọn "vẫn nhập dòng trùng"', async () => {
    const i = id(); await L.importBatch(saleA, { importId: i, onDuplicate: 'skip', rows: [r(2, { phone: '0988777666' })] });
    assert.equal((await L.importBatch(saleA, { importId: i, onDuplicate: 'skip', rows: [r(102, { phone: '0988 777 666' })] })).results[0].status, 'duplicate');
    const forced = (await L.importBatch(saleA, { importId: id(), onDuplicate: 'import', rows: [r(2, { phone: '0988777666' })] })).results[0]; assert.equal(forced.status, 'created'); assert.ok(forced.message.startsWith('Đã nhập dù'));
  });
  it('gửi lại cùng lô (lỗi mạng) không tạo trùng', async () => {
    const i = id(), body = { importId: i, onDuplicate: 'import', rows: [r(2, { phone: '0977000111' })] }; const a = await L.importBatch(saleA, body), b = await L.importBatch(saleA, body);
    assert.equal(a.results[0].code, b.results[0].code); assert.equal([...fake.data.keys()].filter(k => k.startsWith('leads/saleA')).length, 1); assert.equal((fake.data.get('counters/org1_lead') as { value: number }).value, 2);
  });
  it('thống kê lần nhập được ghi lại để theo dõi', async () => {
    const i = id(); await L.importBatch(saleA, { importId: i, fileName: 'a.csv', total: 3, rows: [r(2, { phone: '0966555444' }), r(3, {}), r(4, { phone: '0901111222' })] });
    const s = fake.data.get(`leadImports/org1_${i}`) as Record<string, unknown>; assert.deepEqual([s.created, s.duplicates, s.errors, s.processed], [1, 1, 1, 3]);
  });
  it('gán người phụ trách: Giám đốc được; nhân viên chỉ cho mình; email lạ → lỗi dòng', async () => {
    const d = (await L.importBatch(dir, { importId: id(), rows: [r(2, { phone: '0933000111', ownerEmail: 'b@x.vn' }), r(3, { phone: '0933000222', ownerEmail: 'khong@co.vn' })] })).results;
    assert.equal(d[0].status, 'created'); assert.equal(d[1].status, 'error'); assert.ok([...fake.data.entries()].some(([k, v]) => k.startsWith('leads/dir') && (v as { ownerUid: string }).ownerUid === 'saleB'));
    assert.equal((await L.importBatch(saleA, { importId: id(), rows: [r(2, { phone: '0933000333', ownerEmail: 'b@x.vn' })] })).results[0].status, 'error');
  });
  it('phân quyền & dữ liệu đầu vào', async () => { await fails(L.importBatch(cs, { importId: id(), rows: [r(2, { phone: '0901234567' })] }), 403); await fails(L.importBatch(saleA, { importId: 'x', rows: [r(2, {})] }), 400); await fails(L.importBatch(saleA, { importId: id(), rows: [] }), 400); await fails(L.importBatch(saleA, { importId: id(), rows: Array.from({ length: 101 }, (_, i) => r(i + 2, {})) }), 400); });
});
describe('xuất Lead', () => {
  it('chỉ trong phạm vi quyền; giữ số 0 đầu; lọc theo trạng thái / từ khóa', async () => {
    const all = await (await L.exportLeads(dir, {})).text(); assert.ok(all.includes('LD00001')); assert.ok(all.includes('="0901111222"'));
    assert.ok(!(await (await L.exportLeads(saleA, {})).text()).includes('LD00001')); assert.ok((await (await L.exportLeads(saleB, {})).text()).includes('LD00001'));
    assert.ok(!(await (await L.exportLeads(dir, { status: 'lost' })).text()).includes('LD00001')); assert.ok(!(await (await L.exportLeads(dir, { q: 'khongco' })).text()).includes('LD00001')); await fails(L.exportLeads(cs, {}), 403);
  });
});
