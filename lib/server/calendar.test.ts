// Kiểm thử Lịch & Thông báo: lịch cá nhân (quyền chủ/người mời, tách tổ chức), mốc phái sinh theo phạm vi, đồng bộ thông báo (không trùng, giữ trạng thái đã đọc, tự đóng khi hết đúng).
import { beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDb } from './testing/fake-firestore';
import type { Ctx } from './auth';
import { HttpError } from './errors';

let fake = new FakeDb();
mock.module('./firebase-admin', { namedExports: { adminDb: () => fake, adminAuth: () => { throw new Error('không dùng'); } } });
let K: typeof import('./calendar'), N: typeof import('./notifications');

const ctx = (uid: string, role = 'sales', org = 'org1'): Ctx => ({ uid, name: `Tên ${uid}`, role, orgId: org, departmentId: 'dA', branchId: null });
const a = ctx('a'), b = ctx('b'), outsider = ctx('z', 'sales', 'org2');
const NOW = Date.parse('2026-12-05T03:00:00Z');
const fails = async (p: Promise<unknown>, status: number) => assert.rejects(p, (e: unknown) => e instanceof HttpError && e.status === status);
const user = (id: string, o: Record<string, unknown> = {}) => fake.data.set(`users/${id}`, { organizationId: 'org1', displayName: `Tên ${id}`, email: `${id}@x.vn`, status: 'active', ...o });
const ev = (o: Record<string, unknown> = {}) => ({ title: 'Họp nhóm', type: 'meeting', allDay: false, startDate: '2026-12-05', endDate: '2026-12-05', startTime: '09:00', endTime: '10:00', attendeeUids: [], ...o });
const sp = (q: string) => new URLSearchParams(q);
const empty = { items: [], partial: false };

beforeEach(async () => {
  fake = new FakeDb(); ['a', 'b', 'c'].forEach(u => user(u)); user('off', { status: 'disabled' }); user('o2', { organizationId: 'org2' });
  K = await import('./calendar'); N = await import('./notifications');
  K.deps.loaders = { tasks: async () => empty, contracts: async () => empty, receivables: async () => empty, care: async () => empty, quotes: async () => ({ items: [], truncated: false }), opps: async () => ({ items: [], truncated: false }) } as never;
  N.deps.sources = ((c: Ctx, nowMs: number) => K.notificationSources(c, nowMs)) as never;
});

describe('lịch cá nhân', () => {
  it('tạo → chỉ chủ và người được mời thấy; người khác/tổ chức khác không thấy', async () => {
    const { event } = await K.createEvent(a, ev({ attendeeUids: ['b', 'a'] }));
    assert.equal(event.meta!.attendees.length, 1); assert.equal(event.editable, true);
    const q = sp('from=2026-12-01&to=2026-12-31');
    assert.equal((await K.listCalendar(a, q, NOW)).events.length, 1);
    const seenByB = (await K.listCalendar(b, q, NOW)).events[0]; assert.equal(seenByB.editable, false); assert.match(seenByB.subtitle, /mời/);
    assert.equal((await K.listCalendar(ctx('c'), q, NOW)).events.length, 0); assert.equal((await K.listCalendar(outsider, q, NOW)).events.length, 0);
  });
  it('lọc theo khoảng ngày; sự kiện nhiều ngày giao với khoảng', async () => {
    await K.createEvent(a, ev({ allDay: true, startDate: '2026-11-29', endDate: '2026-12-02' }));
    assert.equal((await K.listCalendar(a, sp('from=2026-12-01&to=2026-12-31'), NOW)).events.length, 1);
    assert.equal((await K.listCalendar(a, sp('from=2026-12-03&to=2026-12-31'), NOW)).events.length, 0);
    await fails(K.listCalendar(a, sp('from=bad&to=2026-12-31'), NOW), 400);
  });
  it('người mời phải là nhân sự đang hoạt động cùng công ty', async () => {
    await fails(K.createEvent(a, ev({ attendeeUids: ['off'] })), 400); await fails(K.createEvent(a, ev({ attendeeUids: ['o2'] })), 400); await fails(K.createEvent(a, ev({ title: '' })), 400);
  });
  it('chỉ chủ được sửa/xóa; người được mời bị 403; người lạ 404; xóa mềm', async () => {
    const id = (await K.createEvent(a, ev({ attendeeUids: ['b'] }))).event.id;
    await fails(K.updateEvent(b, id, ev()), 403); await fails(K.deleteEvent(b, id), 403); await fails(K.updateEvent(ctx('c'), id, ev()), 404); await fails(K.deleteEvent(outsider, id), 404);
    const up = await K.updateEvent(a, id, ev({ title: 'Đổi tên', attendeeUids: [] })); assert.equal(up.event.title, 'Đổi tên');
    assert.equal((await K.listCalendar(b, sp('from=2026-12-01&to=2026-12-31'), NOW)).events.length, 0); // đã bỏ b khỏi danh sách mời
    await K.deleteEvent(a, id); assert.equal((await K.listCalendar(a, sp('from=2026-12-01&to=2026-12-31'), NOW)).events.length, 0); await fails(K.deleteEvent(a, id), 404);
  });
});

describe('mốc phái sinh', () => {
  const task = (id: string, o: Record<string, unknown> = {}) => ({ ownerUid: 'a', departmentId: 'dA', row: { id, code: id, title: `Việc ${id}`, customerName: 'KH', status: 'x', statusGroup: 'open', deadlineAt: '2026-12-06T03:00:00Z', completedAt: null, overdue: false, createdAt: null, ownerUid: 'a', ownerName: 'A', ...o } });
  it('lấy đúng từ các bộ tải đã phân quyền, trong khoảng ngày, gắn trạng thái', async () => {
    K.deps.loaders = { ...K.deps.loaders,
      tasks: async () => ({ partial: false, items: [task('t1'), task('t2', { statusGroup: 'done' }), task('t3', { statusGroup: 'cancelled' }), task('t4', { deadlineAt: '2027-03-01T03:00:00Z' }), task('t5', { overdue: true, deadlineAt: '2026-12-03T03:00:00Z' })] }),
      contracts: async () => ({ partial: false, items: [{ ownerUid: 'a', departmentId: null, row: { id: 'k1', code: 'HD1', title: 'HĐ', customerName: 'KH', effectiveStatus: 'active', endDate: '2026-12-20', ownerName: 'A' } }, { ownerUid: 'a', departmentId: null, row: { id: 'k2', code: 'HD2', title: 'HĐ', customerName: 'KH', effectiveStatus: 'ended', endDate: '2026-12-20', ownerName: 'A' } }] }),
      receivables: async () => ({ partial: false, items: [{ ownerUid: 'a', departmentId: null, row: { kind: 'debt', id: 'd1', contractCode: 'HD1', customerName: 'KH', label: 'Đợt 1', amount: 1000, paidAmount: 400, dueDate: '2026-12-10', ownerName: 'A' } }, { ownerUid: 'a', departmentId: null, row: { kind: 'debt', id: 'd2', contractCode: 'HD1', customerName: 'KH', label: 'Đợt 2', amount: 1000, paidAmount: 1000, dueDate: '2026-12-10', ownerName: 'A' } }] }),
    } as never;
    const r = await K.listCalendar(a, sp('from=2026-12-01&to=2026-12-31'), NOW), ids = r.events.map(e => e.id).sort();
    assert.deepEqual(ids, ['contract:k1', 'receivable:d1', 'task:t1', 'task:t2', 'task:t5']);
    const by = Object.fromEntries(r.events.map(e => [e.id, e])); assert.equal(by['task:t2'].status, 'done'); assert.equal(by['task:t5'].status, 'overdue'); assert.equal(by['task:t1'].status, 'upcoming'); assert.match(by['receivable:d1'].title, /600/);
  });
  it('một nguồn lỗi/không đủ quyền không làm hỏng cả lịch và không báo là đầy đủ', async () => {
    K.deps.loaders = { ...K.deps.loaders, contracts: async () => { throw new HttpError(403, 'forbidden', 'x'); }, tasks: async () => ({ partial: true, items: [task('t1')] }) } as never;
    const r = await K.listCalendar(a, sp('from=2026-12-01&to=2026-12-31'), NOW); assert.equal(r.events.length, 1); assert.equal(r.partial, true);
  });
});

describe('thông báo', () => {
  const overdue = (id: string, ownerUid = 'a') => ({ ownerUid, departmentId: null, row: { id, code: id, title: `Việc ${id}`, customerName: '', status: 'x', statusGroup: 'open', deadlineAt: '2026-12-03T03:00:00Z', completedAt: null, overdue: true, createdAt: null, ownerUid, ownerName: '' } });
  let tasks: unknown[] = [];
  beforeEach(() => { tasks = [overdue('t1'), overdue('t2', 'b')]; K.deps.loaders = { ...K.deps.loaders, tasks: async () => ({ partial: false, items: tasks }) } as never; });
  it('chỉ thông báo việc của chính mình; gọi lại không tạo trùng', async () => {
    const r1 = await N.listNotifications(a, sp(''), NOW); assert.equal(r1.items.length, 1); assert.equal(r1.unread, 1); assert.match(r1.items[0].body, /quá hạn/);
    const r2 = await N.listNotifications(a, sp('refresh=1'), NOW + 31_000); assert.equal(r2.items.length, 1);
    assert.equal((await N.listNotifications(b, sp(''), NOW)).items.length, 1); assert.equal((await N.listNotifications(outsider, sp(''), NOW)).items.length, 0);
  });
  it('giới hạn tần suất đồng bộ: trong 5 phút không tải lại; ép làm mới cần ≥ 30 giây', async () => {
    await N.listNotifications(a, sp(''), NOW); tasks = [overdue('t1'), overdue('t9')];
    assert.equal((await N.listNotifications(a, sp(''), NOW + 60_000)).items.length, 1); assert.equal((await N.listNotifications(a, sp('refresh=1'), NOW + 10_000)).items.length, 1);
    assert.equal((await N.listNotifications(a, sp(''), NOW + 6 * 60_000)).items.length, 2);
  });
  it('đã đọc được giữ qua đồng bộ; ẩn thì không hiện lại; điều kiện hết đúng thì tự biến mất; quay lại thì báo lại', async () => {
    const id = (await N.listNotifications(a, sp(''), NOW)).items[0].id;
    await N.actNotifications(a, { action: 'read', ids: [id] }, NOW); tasks = [overdue('t1'), overdue('t9')];
    const r = await N.listNotifications(a, sp(''), NOW + 6 * 60_000); assert.equal(r.items.find(x => x.id === id)!.read, true); assert.equal(r.unread, 1);
    tasks = []; assert.equal((await N.listNotifications(a, sp(''), NOW + 12 * 60_000)).items.length, 0);
    tasks = [overdue('t1')]; const back = await N.listNotifications(a, sp(''), NOW + 18 * 60_000); assert.equal(back.items.length, 1); assert.equal(back.items[0].read, false);
    await N.actNotifications(a, { action: 'dismiss', ids: [id] }, NOW + 18 * 60_000); assert.equal((await N.listNotifications(a, sp(''), NOW + 24 * 60_000)).items.length, 0);
  });
  it('không đụng được thông báo của người khác; thao tác sai bị từ chối', async () => {
    const id = (await N.listNotifications(a, sp(''), NOW)).items[0].id;
    assert.equal((await N.actNotifications(b, { action: 'read', ids: [id] }, NOW)).changed, 0); assert.equal((await N.listNotifications(a, sp(''), NOW)).unread, 1);
    await fails(N.actNotifications(a, { action: 'x', ids: [id] }), 400); await fails(N.actNotifications(a, { action: 'read' }), 400);
    assert.equal((await N.actNotifications(a, { action: 'read', all: true }, NOW)).changed, 1); assert.equal((await N.listNotifications(a, sp(''), NOW)).unread, 0);
  });
  it('lỗi đồng bộ không làm hỏng danh sách và lần sau thử lại ngay', async () => {
    K.deps.loaders = { ...K.deps.loaders, tasks: async () => { throw new Error('boom'); } } as never; // loadSources nuốt lỗi từng nguồn → vẫn đồng bộ được (rỗng)
    assert.equal((await N.listNotifications(a, sp(''), NOW)).syncError, false);
    N.deps.sources = (async () => { throw new Error('sập'); }) as never; const bad = await N.listNotifications(b, sp(''), NOW); assert.equal(bad.syncError, true);
    N.deps.sources = ((c: Ctx, n: number) => K.notificationSources(c, n)) as never; K.deps.loaders = { ...K.deps.loaders, tasks: async () => ({ partial: false, items: tasks }) } as never; tasks = [overdue('t2', 'b')];
    assert.equal((await N.listNotifications(b, sp(''), NOW + 1000)).items.length, 1);
  });
});
