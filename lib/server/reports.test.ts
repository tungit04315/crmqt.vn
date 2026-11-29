// Kiểm thử lớp báo cáo phía máy chủ: phân quyền theo vai trò/phạm vi, lọc, tách tổ chức, nhật ký xuất, từ chối đúng mã lỗi.
import { beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { Timestamp } from 'firebase-admin/firestore';
import { FakeDb } from './testing/fake-firestore';
import type { Ctx } from './auth';
import { HttpError } from './errors';

let fake = new FakeDb();
mock.module('./firebase-admin', { namedExports: { adminDb: () => fake, adminAuth: () => { throw new Error('không dùng'); } } });
let R: typeof import('./reports');

const NOW = Date.parse('2026-11-25T04:00:00Z'), ts = (d: string) => Timestamp.fromMillis(Date.parse(d + 'T03:00:00Z'));
const ctx = (uid: string, role: string, departmentId: string | null = null, org = 'org1'): Ctx => ({ uid, name: `Tên ${uid}`, role, orgId: org, departmentId, branchId: 'b1' });
const salesA = ctx('salesA', 'sales', 'dA'), salesB = ctx('salesB', 'sales', 'dB'), mgrA = ctx('mgrA', 'manager', 'dA'), dir = ctx('dir', 'director'), acc = ctx('acc', 'accountant'), cs = ctx('cs', 'customer_service');
const sp = (o: Record<string, string> = {}) => new URLSearchParams({ period: 'thisMonth', ...o });
const fails = (p: Promise<unknown>, status: number) => assert.rejects(p, (e: unknown) => e instanceof HttpError && e.status === status);
const card = (e: Awaited<ReturnType<typeof R.runReport>>, k: string) => e.report.cards.find(c => c.key === k)!.value;

const contract = (id: string, owner: string, dep: string, o: Record<string, unknown> = {}) => fake.data.set(`contracts/${id}`, {
  organizationId: 'org1', code: id, title: id, type: 'service', status: 'active', customerId: 'c1', value: 1_000, startDate: '2026-11-01', endDate: '2027-11-01', signedDate: '2026-11-10',
  ownerUid: owner, ownerName: owner, departmentId: dep, createdAt: ts('2026-11-01'), updatedAt: ts('2026-11-01'), version: 1, deletedAt: null, ...o });
const customer = (id: string, owner: string, o: Record<string, unknown> = {}) => fake.data.set(`customers/${id}`, { organizationId: 'org1', code: id, name: id, ownerUid: owner, ownerName: owner, status: 'active', createdAt: ts('2026-11-05'), deletedAt: null, ...o });

beforeEach(async () => {
  fake = new FakeDb(); R = await import('./reports');
  for (const [uid, dep] of [['salesA', 'dA'], ['mgrA', 'dA'], ['salesB', 'dB']]) fake.data.set(`users/${uid}`, { organizationId: 'org1', displayName: uid, departmentId: dep });
  fake.data.set('departments/dA', { organizationId: 'org1', name: 'Phòng A' }); fake.data.set('departments/dB', { organizationId: 'org1', name: 'Phòng B' });
  fake.data.set('customers/c1', { organizationId: 'org1', code: 'KH1', name: 'Khách 1', deletedAt: null });
  customer('k1', 'salesA'); customer('k2', 'salesB'); customer('k3', 'salesA', { deletedAt: ts('2026-11-06') }); customer('kx', 'salesA', { organizationId: 'org2' });
  contract('HD1', 'salesA', 'dA', { value: 5_000 }); contract('HD2', 'salesB', 'dB', { value: 7_000 });
  contract('HD3', 'salesA', 'dA', { status: 'draft', signedDate: null, value: 9_999 }); contract('HD4', 'salesA', 'dA', { status: 'cancelled', value: 8_888 });
});

describe('phân quyền & phạm vi', () => {
  it('khách hàng: Nhân viên KD chỉ thấy của mình; Trưởng phòng thấy phòng mình; Giám đốc thấy cả công ty; bỏ qua bản ghi đã xóa và tổ chức khác', async () => {
    assert.equal(card(await R.runReport(salesA, 'customers', sp(), NOW), 'total'), 1);
    assert.equal(card(await R.runReport(mgrA, 'customers', sp(), NOW), 'total'), 1);
    assert.equal(card(await R.runReport(dir, 'customers', sp(), NOW), 'total'), 3); // gồm khách c1 (không có người phụ trách)
    assert.equal(card(await R.runReport(cs, 'customers', sp(), NOW), 'total'), 3);
  });
  it('bộ lọc nhân viên/phòng ban chỉ thu hẹp thêm, không mở rộng quyền', async () => {
    assert.equal(card(await R.runReport(dir, 'customers', sp({ ownerUid: 'salesB' }), NOW), 'total'), 1);
    assert.equal(card(await R.runReport(dir, 'customers', sp({ departmentId: 'dA' }), NOW), 'total'), 1);
    assert.equal(card(await R.runReport(salesA, 'customers', sp({ ownerUid: 'salesB' }), NOW), 'total'), 0); // cố xem người khác → rỗng
  });
  it('Lead: kế toán/CSKH bị 403; Trưởng phòng chưa gán phòng ban bị 403', async () => {
    await fails(R.runReport(acc, 'leads', sp(), NOW), 403); await fails(R.runReport(cs, 'leads', sp(), NOW), 403);
    await fails(R.runReport(ctx('m2', 'manager', null), 'customers', sp(), NOW), 403);
  });
  it('báo cáo không thuộc vai trò → 403; không tồn tại → 404; tham số sai → 400', async () => {
    await fails(R.runReport(salesA, 'care', sp(), NOW), 403); await fails(R.runReport(salesA, 'nope', sp(), NOW), 404);
    await fails(R.runReport(dir, 'sales', sp({ period: 'bogus' }), NOW), 400); await fails(R.runReport(dir, 'sales', sp({ period: 'custom', from: '2026-12-01', to: '2026-11-01' }), NOW), 400);
    await fails(R.runReport(dir, 'sales', sp({ ownerUid: '../x' }), NOW), 400);
  });
  it('doanh số: đúng quy tắc ký mới và đúng phạm vi hợp đồng của vai trò', async () => {
    assert.equal(card(await R.runReport(dir, 'sales', sp(), NOW), 'signed'), 12_000);
    assert.equal(card(await R.runReport(salesA, 'sales', sp(), NOW), 'signed'), 5_000);
    assert.equal(card(await R.runReport(salesB, 'sales', sp(), NOW), 'signed'), 7_000);
    assert.equal(card(await R.runReport(mgrA, 'sales', sp(), NOW), 'signed'), 5_000);
  });
  it('tùy chọn lọc: chỉ liệt kê nhân viên/phòng ban nằm trong phạm vi', async () => {
    const e = await R.runReport(dir, 'customers', sp(), NOW);
    assert.deepEqual(e.options.owners.map(o => o.uid).sort(), ['salesA', 'salesB']); assert.deepEqual(e.options.departments.map(d => d.name), ['Phòng A', 'Phòng B']);
    assert.deepEqual((await R.runReport(salesA, 'customers', sp(), NOW)).options.owners.map(o => o.uid), ['salesA']);
  });
  it('tag lọc bảng phía máy chủ', async () => {
    const e = await R.runReport(dir, 'sales', sp({ tag: 'own:salesB' }), NOW); assert.equal(e.report.rows.length, 1);
  });
});

describe('xuất báo cáo & nhật ký', () => {
  it('chỉ super_admin/giám đốc/trưởng phòng/kế toán được xuất; Nhân viên KD bị 403 và không có nhật ký', async () => {
    await fails(R.exportReport(salesA, 'customers', sp(), 'csv', NOW), 403); assert.equal(fake.docsIn('reportAuditLogs').length, 0);
  });
  it('CSV: có BOM + tiêu đề, ghi nhật ký (người xuất, bộ lọc, số dòng) trước khi trả file', async () => {
    const res = await R.exportReport(dir, 'sales', sp({ ownerUid: 'salesA' }), 'csv', NOW), buf = Buffer.from(await res.arrayBuffer()), text = buf.toString('utf8');
    assert.deepEqual([...buf.subarray(0, 3)], [0xef, 0xbb, 0xbf]); assert.ok(text.slice(1).startsWith('Mã,Hợp đồng')); assert.ok(text.includes('HD1')); assert.ok(!text.includes('HD2')); // BOM để Excel đọc đúng tiếng Việt
    assert.match(res.headers.get('Content-Disposition') ?? '', /bao-cao-sales-2026-11-01_2026-11-25\.csv/);
    const logs = fake.docsIn('reportAuditLogs'); assert.equal(logs.length, 1);
    const l = fake.data.get(logs[0])!; assert.deepEqual([l.uid, l.action, l.reportKey, l.format, l.rowCount, l.organizationId], ['dir', 'export', 'sales', 'csv', 1, 'org1']);
    assert.equal((l.filters as { ownerUid: string }).ownerUid, 'salesA');
  });
  it('Excel: trả ma trận + cờ cột số; định dạng lạ → 400', async () => {
    const j = await (await R.exportReport(acc, 'sales', sp(), 'xlsx', NOW)).json() as { matrix: string[][]; numeric: boolean[] };
    assert.equal(j.matrix[0][0], 'Mã'); assert.equal(j.numeric[4], true); assert.equal(fake.docsIn('reportAuditLogs').length, 1);
    await fails(R.exportReport(dir, 'sales', sp(), 'exe', NOW), 400);
  });
  it('dữ liệu có công thức độc hại được vô hiệu hóa trong file xuất', async () => {
    customer('kh', 'salesA', { name: '=HYPERLINK("http://x")' });
    const t = await (await R.exportReport(dir, 'customers', sp(), 'csv', NOW)).text(); assert.ok(t.includes(`'=HYPERLINK`)); assert.ok(!/(^|,)=HYPERLINK/m.test(t));
  });
  it('không ghi được nhật ký → không xuất file (fail-closed)', async () => {
    const real = fake.collection.bind(fake);
    (fake as unknown as { collection: (n: string) => unknown }).collection = (n: string) => (n === 'reportAuditLogs' ? { doc: () => ({ set: async () => { throw new Error('ghi lỗi'); } }) } : real(n));
    await assert.rejects(R.exportReport(dir, 'customers', sp(), 'csv', NOW));
  });
  it('Trung tâm báo cáo: liệt kê theo vai trò, kèm mục chưa có dữ liệu nguồn', async () => {
    const a = await R.reportCenter(acc), s = await R.reportCenter(salesA);
    assert.ok(a.groups.some(g => g.key === 'sales') && !a.groups.some(g => g.key === 'leads')); assert.equal(s.can.export, false); assert.ok(a.pending.length >= 4);
  });
});

describe('báo cáo thanh toán & công nợ', () => {
  const recv = (id: string, owner: string, dep: string, o: Record<string, unknown> = {}) => fake.data.set(`receivables/${id}`, { organizationId: 'org1', contractId: 'HD1', contractCode: 'HD1', contractTitle: 'HD1', customerId: 'c1', customerName: 'Khách 1', seq: 1, label: 'Đợt 1', amount: 1000, paidAmount: 0, dueDate: '2026-10-01', lastPaidDate: null, ownerUid: owner, ownerName: owner, departmentId: dep, version: 1, deletedAt: null, createdAt: ts('2026-10-01'), ...o });
  const pay = (id: string, owner: string, dep: string, amount: number, date: string, o: Record<string, unknown> = {}) => fake.data.set(`receivablePayments/${id}`, { organizationId: 'org1', receivableId: 'r1', contractId: 'HD1', customerName: 'Khách 1', amount, paidDate: date, method: 'cash', voided: false, ownerUid: owner, departmentId: dep, createdAt: ts(date), ...o });
  beforeEach(() => {
    recv('r1', 'salesA', 'dA', { paidAmount: 400 }); recv('r2', 'salesB', 'dB', { amount: 500, dueDate: '2099-01-01' });
    pay('p1', 'salesA', 'dA', 300, '2026-11-10'); pay('p2', 'salesA', 'dA', 100, '2026-10-10'); pay('p3', 'salesA', 'dA', 999, '2026-11-11', { voided: true });
  });
  it('số liệu: đã thu trong kỳ, còn phải thu, quá hạn; bỏ qua lần thu đã hủy', async () => {
    const e = await R.runReport(dir, 'receivables', sp(), NOW);
    assert.equal(card(e, 'collected'), 300); assert.equal(card(e, 'outstanding'), 600 + 500); assert.equal(card(e, 'overdue'), 600); assert.equal(card(e, 'planned'), 1500);
    assert.equal(e.report.rows.length, 2);
  });
  it('phân quyền: sales chỉ thấy của mình, accountant thấy tất cả, vai trò khác 403', async () => {
    assert.equal((await R.runReport(salesA, 'receivables', sp(), NOW)).report.rows.length, 1);
    assert.equal(card(await R.runReport(salesB, 'receivables', sp(), NOW), 'collected'), 0);
    assert.equal((await R.runReport(acc, 'receivables', sp(), NOW)).report.rows.length, 2);
    await fails(R.runReport(cs, 'receivables', sp(), NOW), 403);
  });
  it('lọc theo thẻ nợ quá hạn', async () => {
    const e = await R.runReport(dir, 'receivables', sp({ tag: 'st:overdue' }), NOW); assert.equal(e.report.rows.length, 1);
  });
});

describe('tổng quan báo cáo', () => {
  it('trả về đúng các báo cáo theo vai trò kèm thẻ chính; không rò dữ liệu ngoài phạm vi', async () => {
    const d = await R.reportOverview(dir, sp(), NOW), k = (x: typeof d) => x.items.map(i => i.key);
    assert.ok(k(d).includes('sales') && k(d).includes('receivables') && d.items.every(i => i.ok));
    const sales = d.items.find(i => i.key === 'sales'); assert.ok(sales && sales.ok && sales.cards.length > 0);
    const a = await R.reportOverview(salesA, sp(), NOW), s = a.items.find(i => i.key === 'sales');
    assert.ok(s && s.ok && s.cards.find(c => c.key === 'signed')!.value === 5_000);
    assert.ok(!k(a).includes('care'));
  });
  it('kỳ sai → 400', async () => { await fails(R.reportOverview(dir, new URLSearchParams({ period: 'xyz' }), NOW), 400); });
});

describe('bộ lọc khách hàng', () => {
  beforeEach(() => { fake.data.set('customers/c2', { organizationId: 'org1', code: 'KH2', name: 'Khách 2', deletedAt: null }); contract('HD5', 'salesA', 'dA', { value: 2_000, customerId: 'c2' }); });
  it('doanh số lọc theo khách hàng; danh sách khách hàng lấy từ dữ liệu trong phạm vi', async () => {
    const all = await R.runReport(dir, 'sales', sp(), NOW), c2 = await R.runReport(dir, 'sales', sp({ customerId: 'c2' }), NOW);
    assert.equal(card(all, 'signed'), 14_000); assert.equal(card(c2, 'signed'), 2_000); assert.equal(card(await R.runReport(dir, 'sales', sp({ customerId: 'c1' }), NOW), 'signed'), 12_000);
    assert.deepEqual(all.options.customers.map(x => x.id).sort(), ['c1', 'c2']);
  });
  it('không mở rộng quyền: Nhân viên KD lọc khách hàng của người khác vẫn không thấy gì', async () => {
    const e = await R.runReport(salesB, 'sales', sp({ customerId: 'c2' }), NOW); assert.equal(card(e, 'signed'), 0);
    assert.ok(!(await R.runReport(salesB, 'sales', sp(), NOW)).options.customers.some(x => x.id === 'c2'));
  });
  it('xuất CSV tôn trọng bộ lọc khách hàng', async () => {
    const r = await R.exportReport(dir, 'contracts', sp({ customerId: 'c2' }), 'csv', NOW); const t = Buffer.from(await r.arrayBuffer()).toString('utf8');
    assert.match(t, /HD5/); assert.doesNotMatch(t, /HD1/);
  });
});
