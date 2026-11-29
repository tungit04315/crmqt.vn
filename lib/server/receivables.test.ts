import { beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { Timestamp } from 'firebase-admin/firestore';
import { FakeDb } from './testing/fake-firestore';
import type { Ctx } from './auth';
import { HttpError } from './errors';

let fake = new FakeDb();
mock.module('./firebase-admin', { namedExports: { adminDb: () => fake, adminAuth: () => { throw new Error('không dùng'); } } });
let R: typeof import('./receivables');

const ts = (d: string) => Timestamp.fromMillis(Date.parse(d + 'T03:00:00Z'));
const ctx = (uid: string, role: string, departmentId: string | null = null, org = 'org1'): Ctx => ({ uid, name: `Tên ${uid}`, role, orgId: org, departmentId, branchId: 'b1' });
const acc = ctx('acc', 'accountant'), dir = ctx('dir', 'director'), mgrA = ctx('mgrA', 'manager', 'dA'), salesA = ctx('salesA', 'sales', 'dA'), salesB = ctx('salesB', 'sales', 'dB'), cs = ctx('cs', 'customer_service'), accOther = ctx('accX', 'accountant', null, 'org2');
const fails = (p: Promise<unknown>, status: number) => assert.rejects(p, (e: unknown) => e instanceof HttpError && e.status === status);
const rid = (n: number) => `req-${String(n).padStart(16, '0')}`;
const items = [{ label: 'Đợt 1', amount: 600, dueDate: '2020-01-01' }, { label: 'Đợt 2', amount: 400, dueDate: '2099-01-01' }];

const contract = (id: string, owner: string, dep: string, o: Record<string, unknown> = {}) => fake.data.set(`contracts/${id}`, {
  organizationId: 'org1', code: id, title: id, type: 'service', status: 'active', customerId: 'c1', value: 1000, signedDate: '2026-11-10', startDate: '2026-11-10', endDate: '2027-11-10',
  ownerUid: owner, ownerName: owner, departmentId: dep, createdAt: ts('2026-11-01'), updatedAt: ts('2026-11-01'), version: 1, deletedAt: null, ...o });

async function plan(id: string) { await R.createPlan(acc, id, { items }); }
const recvIds = () => fake.docsIn('receivables').filter(p => p.split('/').length === 2);

beforeEach(async () => {
  fake = new FakeDb(); R = await import('./receivables');
  fake.data.set('customers/c1', { organizationId: 'org1', code: 'KH1', name: 'Khách 1', deletedAt: null });
  for (const [uid, dep] of [['salesA', 'dA'], ['mgrA', 'dA'], ['salesB', 'dB']]) fake.data.set(`users/${uid}`, { organizationId: 'org1', displayName: uid, departmentId: dep });
  contract('HD1', 'salesA', 'dA'); contract('HD2', 'salesB', 'dB'); contract('HD3', 'salesA', 'dA', { status: 'draft', signedDate: null });
});

describe('kế hoạch thu', () => {
  it('chỉ Kế toán/Giám đốc/Super Admin được lập; vai trò khác 403', async () => {
    await fails(R.createPlan(salesA, 'HD1', { items }), 403); await fails(R.createPlan(mgrA, 'HD1', { items }), 403); await fails(R.createPlan(cs, 'HD1', { items }), 403);
    await R.createPlan(dir, 'HD1', { items });
  });
  it('tạo đủ khoản + chặn lập lần hai + sai tổng + hợp đồng chưa ký + khác tổ chức', async () => {
    await plan('HD1'); assert.equal(recvIds().length, 2);
    await fails(R.createPlan(acc, 'HD1', { items }), 409);
    await fails(R.createPlan(acc, 'HD2', { items: [{ ...items[0], amount: 1 }, items[1]] }), 400);
    await fails(R.createPlan(acc, 'HD3', { items }), 409);
    await fails(R.createPlan(accOther, 'HD2', { items }), 404);
  });
  it('pendingPlans liệt kê HĐ đã ký chưa có kế hoạch; vai trò không ghi nhận danh sách rỗng', async () => {
    assert.deepEqual((await R.pendingPlans(acc)).map(x => x.code).sort(), ['HD1', 'HD2']);
    await plan('HD1'); assert.deepEqual((await R.pendingPlans(acc)).map(x => x.code), ['HD2']);
    assert.deepEqual(await R.pendingPlans(salesA), []);
  });
  it('gợi ý: hợp đồng nhập tay → 1 đợt 100%', async () => {
    const s = await R.planSuggestion(acc, 'HD1'); assert.equal(s.items.length, 1); assert.equal(s.items[0].amount, 1000); assert.equal(s.hasPlan, false);
    await fails(R.planSuggestion(salesA, 'HD1'), 403);
  });
});
describe('phạm vi xem', () => {
  beforeEach(async () => { await plan('HD1'); await R.createPlan(acc, 'HD2', { items }); });
  it('mỗi vai trò thấy đúng phạm vi', async () => {
    assert.equal((await R.listReceivables(acc)).items.length, 4); assert.equal((await R.listReceivables(dir)).items.length, 4);
    assert.equal((await R.listReceivables(mgrA)).items.length, 2); assert.equal((await R.listReceivables(salesA)).items.length, 2); assert.equal((await R.listReceivables(salesB)).items.length, 2);
    await fails(R.listReceivables(cs), 403); assert.equal((await R.listReceivables(accOther)).items.length, 0);
  });
  it('sales/manager không ghi nhận được và không xem chi tiết khoản của người khác', async () => {
    const id = (await R.listReceivables(salesA)).items[0].id;
    await fails(R.recordPayment(salesA, id, { requestId: rid(1), amount: 10, paidDate: '2026-11-20', method: 'cash' }), 403);
    await fails(R.receivableDetail(salesB, id), 404); await R.receivableDetail(salesA, id);
  });
  it('tổng hợp: quá hạn và tuổi nợ', async () => {
    const s = (await R.listReceivables(acc)).summary; assert.equal(s.planned, 2000); assert.equal(s.overdue, 1200); assert.equal(s.overdueCount, 2); assert.equal(s.aging.find(a => a.key === 'd90p')!.amount, 1200); assert.equal(s.aging.find(a => a.key === 'current')!.amount, 800);
  });
});
describe('ghi nhận / hủy thu', () => {
  let id: string;
  beforeEach(async () => { await plan('HD1'); id = (await R.listReceivables(acc)).items.find(x => x.seq === 1)!.id; });
  const pay = (n: number, amount: number, o: object = {}) => R.recordPayment(acc, id, { requestId: rid(n), amount, paidDate: '2026-11-20', method: 'transfer', ...o });
  it('thu một phần rồi đủ; không vượt số còn lại', async () => {
    await pay(1, 200); let r = (await R.receivableDetail(acc, id)).receivable; assert.equal(r.paidAmount, 200); assert.equal(r.remaining, 400); assert.equal(r.status, 'overdue');
    await fails(pay(2, 401), 400); await pay(3, 400); r = (await R.receivableDetail(acc, id)).receivable; assert.equal(r.status, 'paid'); assert.equal(r.remaining, 0);
    await fails(pay(4, 1), 400);
  });
  it('idempotent theo requestId', async () => {
    const a = await pay(1, 100), b = await pay(1, 100); assert.equal(b.duplicate, true); assert.equal(a.id, b.id);
    assert.equal((await R.receivableDetail(acc, id)).receivable.paidAmount, 100);
  });
  it('hủy: trừ lại, giữ bản ghi, cần lý do, không hủy hai lần', async () => {
    const a = await pay(1, 300); await fails(R.voidPayment(acc, a.id, { reason: '' }), 400);
    await fails(R.voidPayment(salesA, a.id, { reason: 'Nhập nhầm' }), 403);
    await R.voidPayment(acc, a.id, { reason: 'Nhập nhầm' }); const d = await R.receivableDetail(acc, id);
    assert.equal(d.receivable.paidAmount, 0); assert.equal(d.payments.length, 1); assert.equal(d.payments[0].voided, true);
    await fails(R.voidPayment(acc, a.id, { reason: 'Nhập nhầm' }), 409); assert.ok(d.history.some(h => h.type === 'void'));
    assert.equal((await R.listPaymentsInScope(acc)).items.length, 0);
  });
  it('đổi hạn: khóa phiên bản và không đổi khi đã thu đủ', async () => {
    const r = (await R.receivableDetail(acc, id)).receivable;
    await fails(R.setDueDate(acc, id, { dueDate: '2027-01-01', version: r.version + 5 }), 409);
    await R.setDueDate(acc, id, { dueDate: '2027-01-01', version: r.version }); assert.equal((await R.receivableDetail(acc, id)).receivable.dueDate, '2027-01-01');
    await pay(9, 600); const v = (await R.receivableDetail(acc, id)).receivable.version; await fails(R.setDueDate(acc, id, { dueDate: '2027-02-01', version: v }), 409);
    await fails(R.setDueDate(salesA, id, { dueDate: '2027-01-01', version: v }), 403);
  });
});

describe('nhắc nợ qua email', () => {
  let id: string; const sent: { to: string; subject: string; html: string }[] = []; let clock = Date.parse('2026-11-29T03:00:00Z');
  beforeEach(async () => {
    sent.length = 0; clock = Date.parse('2026-11-29T03:00:00Z');
    R.deps.mailer = () => ({ send: async m => { sent.push(m); return { id: 'ok' }; } }); R.deps.now = () => clock;
    fake.data.set('customers/c1', { organizationId: 'org1', code: 'KH1', name: 'Khách 1', email: 'khach@example.com', deletedAt: null });
    await plan('HD1'); id = (await R.listReceivables(acc)).items.find(x => x.seq === 1)!.id;
  });
  it('xem trước: người nhận mặc định là email khách, nêu quá hạn; chỉ người có quyền ghi', async () => {
    const p = await R.reminderPreview(acc, id); assert.equal(p.to, 'khach@example.com'); assert.match(p.subject, /Quá hạn/); assert.match(p.html, /600/);
    await fails(R.reminderPreview(salesA, id), 403);
  });
  it('gửi thành công, ghi lịch sử, chặn gửi lại trong 24 giờ, cho phép sau 24 giờ', async () => {
    await R.sendReminder(acc, id, { to: 'khach@example.com' }); assert.equal(sent.length, 1);
    const d = await R.receivableDetail(acc, id); assert.equal(d.receivable.reminderCount, 1); assert.ok(d.history.some(h => h.type === 'reminder'));
    await fails(R.sendReminder(acc, id, { to: 'khach@example.com' }), 409); assert.equal(sent.length, 1);
    clock += 25 * 3600_000; await R.sendReminder(acc, id, { to: 'khach@example.com' }); assert.equal(sent.length, 2);
  });
  it('email sai → 400; lỗi gửi → không tính đã nhắc; khoản đã thu đủ → 409', async () => {
    await fails(R.sendReminder(acc, id, { to: 'abc' }), 400);
    R.deps.mailer = () => ({ send: async () => { throw new HttpError(502, 'email-failed', 'x'); } }); await fails(R.sendReminder(acc, id, { to: 'a@b.vn' }), 502);
    assert.equal((await R.receivableDetail(acc, id)).receivable.reminderCount, 0);
    await R.recordPayment(acc, id, { requestId: rid(5), amount: 600, paidDate: '2026-11-20', method: 'cash' }); await fails(R.sendReminder(acc, id, { to: 'a@b.vn' }), 409);
  });
});
