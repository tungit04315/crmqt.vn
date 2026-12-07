import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, buildNotifications, daysOf, layoutDay, monthCells, overlapsRange, parseEvent, parseRange, startOfWeek, vnDate, vnTime, vnToMs, type CalEvent } from './calendar-core';

const NOW = Date.parse('2026-12-05T03:00:00Z'); // 10:00 ngày 05/12/2026 giờ VN (Thứ Bảy)
const ev = (id: string, s: string, e: string | null, allDay = false): CalEvent => ({ id, source: 'event', title: id, subtitle: '', start: s, end: e, allDay, status: 'upcoming', ownerUid: 'u', ownerName: 'U', href: null, editable: true });
describe('ngày giờ Việt Nam', () => {
  it('đổi qua lại UTC ↔ VN', () => {
    assert.equal(vnDate(Date.parse('2026-12-04T18:30:00Z')), '2026-12-05'); assert.equal(vnTime('2026-12-04T18:30:00Z'), '01:30');
    assert.equal(new Date(vnToMs('2026-12-05', '09:00')).toISOString(), '2026-12-05T02:00:00.000Z');
  });
  it('tuần bắt đầu Thứ 2; lưới tháng luôn 42 ô và chứa cả tháng', () => {
    assert.equal(startOfWeek('2026-12-05'), '2026-11-30'); assert.equal(startOfWeek('2026-11-30'), '2026-11-30'); assert.equal(startOfWeek('2026-12-06'), '2026-11-30');
    const c = monthCells('2026-12-15'); assert.equal(c.length, 42); assert.equal(c[0], '2026-11-30'); assert.ok(c.includes('2026-12-31')); assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  });
});
describe('kiểm tra lịch cá nhân', () => {
  const ok = { title: ' Họp ', type: 'meeting', allDay: false, startDate: '2026-12-05', endDate: '2026-12-05', startTime: '09:00', endTime: '10:00', attendeeUids: ['a', 'a', 'b'] };
  it('hợp lệ: cắt khoảng trắng, bỏ trùng người dự', () => { const r = parseEvent(ok); if (!r.ok) throw new Error(r.error); assert.equal(r.value.title, 'Họp'); assert.deepEqual(r.value.attendeeUids, ['a', 'b']); });
  it('từ chối: thiếu tiêu đề, loại sai, ngày sai, giờ kết thúc ≤ bắt đầu, quá 60 ngày, nhiều người dự', () => {
    for (const bad of [{ ...ok, title: ' ' }, { ...ok, type: 'x' }, { ...ok, startDate: '2026-02-30' }, { ...ok, endTime: '09:00' }, { ...ok, endDate: '2027-03-01' }, { ...ok, endDate: '2026-12-04' }, { ...ok, attendeeUids: Array.from({ length: 31 }, (_, i) => `u${i}`) }, { ...ok, startTime: '9h' }])
      assert.equal(parseEvent(bad).ok, false);
  });
  it('cả ngày: không cần giờ', () => assert.ok(parseEvent({ ...ok, allDay: true, startTime: undefined, endTime: undefined }).ok));
  it('khoảng xem tối đa 100 ngày', () => { assert.ok(parseRange('2026-12-01', '2027-01-11').ok); assert.equal(parseRange('2026-12-01', '2027-06-01').ok, false); assert.equal(parseRange('2026-12-05', '2026-12-01').ok, false); });
});
describe('sự kiện nhiều ngày', () => {
  it('chiếm đúng các ngày; kết thúc 00:00 không lấn sang ngày đó', () => {
    assert.deepEqual(daysOf(ev('a', '2026-12-05', '2026-12-07', true)), ['2026-12-05', '2026-12-06', '2026-12-07']);
    assert.deepEqual(daysOf(ev('b', new Date(vnToMs('2026-12-05', '22:00')).toISOString(), new Date(vnToMs('2026-12-06', '00:00')).toISOString())), ['2026-12-05']);
    assert.equal(overlapsRange(ev('c', '2026-11-28', '2026-12-02', true), '2026-12-01', '2026-12-31'), true); assert.equal(overlapsRange(ev('d', '2027-01-01', null, true), '2026-12-01', '2026-12-31'), false);
  });
});
describe('bố cục lưới giờ', () => {
  const at = (h: string) => new Date(vnToMs('2026-12-05', h)).toISOString();
  it('sự kiện chồng giờ nằm cạnh nhau, không chồng thì độc lập, có chiều cao tối thiểu', () => {
    const p = layoutDay([ev('a', at('09:00'), at('10:30')), ev('b', at('10:00'), at('11:00')), ev('c', at('13:00'), at('13:10')), ev('allday', '2026-12-05', null, true)], '2026-12-05');
    const m = Object.fromEntries(p.map(x => [x.e.id, x])); assert.equal(p.length, 3);
    assert.deepEqual([m.a.col, m.b.col, m.a.cols], [0, 1, 2]); assert.equal(m.c.cols, 1); assert.equal(m.c.height, 30); assert.equal(m.a.top, 540);
  });
});
describe('luật thông báo', () => {
  const base = { uid: 'u1', nowMs: NOW };
  const keys = (s: Parameters<typeof buildNotifications>[0]) => buildNotifications(s).map(n => n.key).sort();
  it('công việc: quá hạn / trong 24 giờ; bỏ qua việc đã xong và việc của người khác', () => {
    const t = (id: string, deadlineAt: string, statusGroup = 'open', ownerUid = 'u1') => ({ id, title: id, customerName: '', deadlineAt, statusGroup, ownerUid });
    assert.deepEqual(keys({ ...base, tasks: [t('a', '2026-12-04T03:00:00Z'), t('b', '2026-12-05T20:00:00Z'), t('c', '2026-12-08T03:00:00Z'), t('d', '2026-12-04T03:00:00Z', 'done'), t('e', '2026-12-04T03:00:00Z', 'open', 'u2')] }), ['task-overdue:a', 'task-soon:b']);
  });
  it('hợp đồng: còn ≤30 ngày; ≤7 ngày là mức khẩn; đã hết/đã hủy thì không báo', () => {
    const k = (id: string, endDate: string, effectiveStatus = 'active') => ({ id, code: id, title: '', customerName: 'KH', endDate, effectiveStatus, ownerUid: 'u1' });
    const r = buildNotifications({ ...base, contracts: [k('a', '2026-12-10'), k('b', '2026-12-30'), k('c', '2027-02-01'), k('d', '2026-12-10', 'ended'), k('e', '2026-12-01')] });
    assert.deepEqual(r.map(x => [x.key, x.level]), [['contract-exp:a:7', 'danger'], ['contract-exp:b:30', 'warning']]);
  });
  it('công nợ: chỉ báo khoản còn dư nợ; quá hạn khẩn, ≤7 ngày cảnh báo', () => {
    const d = (id: string, dueDate: string, paidAmount = 0) => ({ id, contractCode: 'HD1', label: '', customerName: 'KH', amount: 1_000_000, paidAmount, dueDate, ownerUid: 'u1' });
    assert.deepEqual(keys({ ...base, debts: [d('a', '2026-12-01'), d('b', '2026-12-09'), d('c', '2026-12-30'), d('d', '2026-12-01', 1_000_000)] }), ['recv-overdue:a', 'recv-soon:b']);
  });
  it('báo giá/cơ hội/CSKH', () => {
    const r = keys({ ...base,
      quotes: [{ id: 'q1', code: 'BG1', title: '', customerName: '', validUntil: '2026-12-07', effectiveStatus: 'sent', ownerUid: 'u1' }, { id: 'q2', code: 'BG2', title: '', customerName: '', validUntil: '2026-12-07', effectiveStatus: 'draft', ownerUid: 'u1' }],
      opps: [{ id: 'o1', code: 'CH1', title: '', customerName: '', expectedCloseDate: '2026-12-01', status: 'open', ownerUid: 'u1' }, { id: 'o2', code: 'CH2', title: '', customerName: '', expectedCloseDate: '2026-12-01', status: 'won', ownerUid: 'u1' }],
      tickets: [{ id: 't1', code: 'YC1', title: '', customerName: '', resolveDueAt: '2026-12-05T05:00:00Z', status: 'new', ownerUid: 'u1' }, { id: 't2', code: 'YC2', title: '', customerName: '', resolveDueAt: '2026-12-05T01:00:00Z', status: 'resolved', ownerUid: 'u1' }] });
    assert.deepEqual(r, ['care-soon:t1', 'opp-late:o1', 'quote-exp:q1']);
  });
  it('lịch: nhắc trước 60 phút, lời mời mới, lịch cả ngày hôm nay', () => {
    const e = (o: Record<string, unknown>) => ({ id: 'e', title: 'Họp', startIso: '2026-12-05T03:30:00Z', allDay: false, startDate: '2026-12-05', ownerUid: 'u1', ownerName: 'A', attendeeUids: [] as string[], createdAtMs: NOW - 1000, ...o });
    assert.deepEqual(keys({ ...base, events: [e({})] }), ['event-soon:e:2026-12-05T03:30:00Z']);
    assert.deepEqual(keys({ ...base, events: [e({ startIso: '2026-12-05T08:00:00Z' })] }), []);
    assert.deepEqual(keys({ ...base, events: [e({ ownerUid: 'u2', attendeeUids: ['u1'], startIso: '2026-12-06T03:00:00Z' })] }), ['event-invite:e']);
    assert.deepEqual(keys({ ...base, events: [e({ ownerUid: 'u2', attendeeUids: ['u3'] })] }), []);
    assert.deepEqual(keys({ ...base, events: [e({ allDay: true })] }), ['event-today:e:2026-12-05']);
  });
  it('người quản lý: nhận thêm cảnh báo KHẨN của nhân viên (kèm tên), không nhận mức cảnh báo/thông tin của người khác', () => {
    const t = (id: string, deadlineAt: string, ownerUid: string) => ({ id, title: id, customerName: '', deadlineAt, statusGroup: 'open', ownerUid, ownerName: 'Nguyễn A' });
    const tasks = [t('a', '2026-12-04T03:00:00Z', 'u2'), t('b', '2026-12-05T20:00:00Z', 'u2'), t('c', '2026-12-04T03:00:00Z', 'u1')];
    assert.deepEqual(keys({ ...base, tasks }), ['task-overdue:c']);
    const r = buildNotifications({ ...base, oversight: true, tasks });
    assert.deepEqual(r.map(x => x.key).sort(), ['task-overdue:a', 'task-overdue:c']); assert.match(r.find(x => x.key === 'task-overdue:a')!.body, /^Nguyễn A: /); assert.doesNotMatch(r.find(x => x.key === 'task-overdue:c')!.body, /^Nguyễn A/);
  });
});
