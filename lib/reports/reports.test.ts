import test from 'node:test';
import assert from 'node:assert/strict';
import { buckets, dateOf, previousRange, resolveRange, todayVN } from './period';
import { buildContracts, buildCustomers, buildLeads, buildOpportunities, buildQuotations, buildSales, buildTasks, buildCare, type ContractIn } from './build';
import { matchTag } from './tags';
import { safeCell, toCsv, toMatrix } from './export';

// 2026-11-25 11:00 giờ VN = 04:00 UTC
const NOW = Date.parse('2026-11-25T04:00:00Z');
const rg = (k: Parameters<typeof resolveRange>[0], c?: { from?: string; to?: string }) => { const r = resolveRange(k, NOW, c); assert.ok(!('error' in r)); return r as { from: string; to: string }; };
const ctx = (k: Parameters<typeof resolveRange>[0] = 'thisMonth') => { const range = rg(k); return { range, prev: previousRange(k, range), nowMs: NOW }; };

test('kỳ: các mốc theo giờ Việt Nam', () => {
  assert.equal(todayVN(Date.parse('2026-11-24T18:00:00Z')), '2026-11-25'); // 01:00 sáng VN ngày 25
  assert.deepEqual(rg('today'), { from: '2026-11-25', to: '2026-11-25' });
  assert.deepEqual(rg('last7'), { from: '2026-11-19', to: '2026-11-25' });
  assert.deepEqual(rg('thisMonth'), { from: '2026-11-01', to: '2026-11-25' });
  assert.deepEqual(rg('lastMonth'), { from: '2026-10-01', to: '2026-10-31' });
  assert.deepEqual(rg('thisQuarter'), { from: '2026-10-01', to: '2026-11-25' });
  assert.deepEqual(rg('lastQuarter'), { from: '2026-07-01', to: '2026-09-30' });
  assert.deepEqual(rg('lastYear'), { from: '2025-01-01', to: '2025-12-31' });
});
test('kỳ trước để so sánh', () => {
  assert.deepEqual(previousRange('thisMonth', rg('thisMonth')), { from: '2026-10-01', to: '2026-10-25' });
  assert.deepEqual(previousRange('lastMonth', rg('lastMonth')), { from: '2026-09-01', to: '2026-09-30' });
  assert.deepEqual(previousRange('last7', rg('last7')), { from: '2026-11-12', to: '2026-11-18' });
  assert.deepEqual(previousRange('thisYear', rg('thisYear')), { from: '2025-01-01', to: '2025-11-25' });
  const m = previousRange('thisMonth', { from: '2026-03-01', to: '2026-03-31' }); assert.deepEqual(m, { from: '2026-02-01', to: '2026-02-28' }); // tháng ngắn hơn
});
test('kỳ tùy chọn: từ chối đảo ngược, sai định dạng, > 3 năm', () => {
  assert.ok('error' in (resolveRange('custom', NOW, { from: '2026-02-01', to: '2026-01-01' }) as object));
  assert.ok('error' in (resolveRange('custom', NOW, { from: '2026-13-01', to: '2026-14-01' }) as object));
  assert.ok('error' in (resolveRange('custom', NOW, { from: '2020-01-01', to: '2026-01-01' }) as object));
  assert.ok(!('error' in (resolveRange('custom', NOW, { from: '2026-01-01', to: '2026-01-31' }) as object)));
});
test('dateOf: chuỗi có giờ đổi sang ngày VN', () => { assert.equal(dateOf('2026-11-24T18:30:00.000Z'), '2026-11-25'); assert.equal(dateOf('2026-11-24'), '2026-11-24'); assert.equal(dateOf('x'), null); });
test('buckets: ≤ 62 ngày theo ngày, dài hơn theo tháng', () => {
  assert.equal(buckets({ from: '2026-11-01', to: '2026-11-25' }).labels.length, 25);
  assert.deepEqual(buckets({ from: '2026-01-01', to: '2026-04-10' }).labels, ['2026-01', '2026-02', '2026-03', '2026-04']);
});

const person = { ownerUid: 'u1', ownerName: 'An' };
const ct = (o: Partial<ContractIn>): ContractIn => ({ id: 'c', code: 'HD1', title: 't', customerName: 'KH', typeLabel: 'Dịch vụ', status: 'active', effectiveStatus: 'active', statusLabel: 'Đang hiệu lực', value: 1000, signedDate: '2026-11-10', endDate: null, createdAt: '2026-11-01', ...person, ...o });
const card = (r: { cards: { key: string; value: number | null }[] }, k: string) => r.cards.find(x => x.key === k)!.value;

test('doanh số ký mới: chỉ hợp đồng đã ký có Ngày ký trong kỳ, loại hủy/dự thảo/chờ ký', () => {
  const rows = [ct({ id: '1', value: 1000 }), ct({ id: '2', status: 'ended', effectiveStatus: 'ended', value: 500 }), ct({ id: '3', status: 'draft', effectiveStatus: 'draft', signedDate: null, value: 9999 }),
    ct({ id: '4', status: 'cancelled', effectiveStatus: 'cancelled', value: 7777 }), ct({ id: '5', status: 'pending_signature', effectiveStatus: 'pending_signature', signedDate: null, value: 4444 }),
    ct({ id: '6', signedDate: '2026-10-05', value: 200 }), ct({ id: '7', signedDate: '2026-09-05', value: 300 })];
  const r = buildSales(rows, ctx('thisMonth'));
  assert.equal(card(r, 'signed'), 1500); assert.equal(card(r, 'count'), 2);
  assert.equal(r.cards.find(x => x.key === 'signed')!.prev, 200); assert.equal(r.cards.find(x => x.key === 'signed')!.growth, 650);
  assert.equal(r.rows.filter(x => matchTag(x.tags, 'signedP')).length, 2);
  assert.ok(r.notes.some(n => n.includes('Doanh số ký mới ≠')));
});
test('doanh số: kỳ trước bằng 0 → không tính tăng trưởng (null, không chia 0)', () => {
  const r = buildSales([ct({ signedDate: '2026-11-10' })], ctx('thisMonth')); assert.equal(card(r, 'growth'), null);
});
test('hợp đồng: thẻ trạng thái & tổng giá trị không tính hợp đồng hủy', () => {
  const r = buildContracts([ct({ id: '1' }), ct({ id: '2', status: 'cancelled', effectiveStatus: 'cancelled', value: 5000 }), ct({ id: '3', effectiveStatus: 'expiring', statusLabel: 'Sắp hết hạn' }), ct({ id: '4', status: 'ended', effectiveStatus: 'expired', statusLabel: 'Hết hạn' })], ctx());
  assert.equal(card(r, 'total'), 3); assert.equal(card(r, 'value'), 3000); assert.equal(card(r, 'active'), 2); assert.equal(card(r, 'expiring'), 1); assert.equal(card(r, 'ended'), 1);
  assert.equal(r.rows.filter(x => matchTag(x.tags, 'st:ended')).length, 1); assert.equal(r.rows.filter(x => matchTag(x.tags, 'st:active')).length, 2);
});

test('cơ hội: tách giá trị tiềm năng / dự báo / thắng; tỷ lệ thắng; thời gian xử lý', () => {
  const o = (id: string, status: 'open' | 'won' | 'lost', value: number, probability: number, closedAt: string | null, createdAt = '2026-11-01') => ({ id, code: id, title: id, customerName: 'K', value, probability, stageName: 'Đàm phán', status, lostReason: status === 'lost' ? 'Giá' : '', createdAt, closedAt, ...person });
  const r = buildOpportunities([o('a', 'open', 1000, 50, null), o('b', 'open', 2000, 10, null), o('c', 'won', 700, 100, '2026-11-11'), o('d', 'lost', 300, 0, '2026-11-21'), o('e', 'won', 100, 100, '2026-10-02')], ctx());
  assert.equal(card(r, 'openValue'), 3000); assert.equal(card(r, 'forecast'), 700); assert.equal(card(r, 'won'), 1); assert.equal(card(r, 'wonValue'), 700);
  assert.equal(card(r, 'rate'), 50); assert.equal(card(r, 'avgDays'), 15);
  assert.equal(r.cards.find(x => x.key === 'won')!.prev, 1);
});
test('lead: tỷ lệ chuyển đổi trên Lead tiếp nhận trong kỳ', () => {
  const l = (id: string, status: string, createdAt: string) => ({ id, code: id, name: id, source: 'Web', status, statusLabel: status, createdAt, ...person });
  const r = buildLeads([l('1', 'converted', '2026-11-02'), l('2', 'new', '2026-11-03'), l('3', 'lost', '2026-11-04'), l('4', 'converted', '2026-10-04'), l('5', 'qualified', '2026-11-05')], ctx());
  assert.equal(card(r, 'received'), 4); assert.equal(card(r, 'converted'), 1); assert.equal(card(r, 'rate'), 25); assert.equal(card(r, 'working'), 1);
});
test('báo giá: tỷ lệ chấp nhận chỉ trên báo giá đã có kết quả', () => {
  const q = (id: string, status: string, total: number) => ({ id, code: id, title: id, customerName: 'K', status, statusLabel: status, grandTotal: total, issueDate: '2026-11-05', ...person });
  const r = buildQuotations([q('1', 'accepted', 100), q('2', 'rejected', 100), q('3', 'sent', 100), q('4', 'draft', 100), q('5', 'expired', 100)], ctx());
  assert.equal(card(r, 'total'), 5); assert.equal(card(r, 'rate'), 33.3); assert.equal(card(r, 'value'), 500);
});
test('công việc: đúng hạn / quá hạn / chưa có dữ liệu → null', () => {
  const t = (id: string, g: string, deadline: string | null, done: string | null, overdue = false) => ({ id, code: id, title: id, customerName: '', status: g, statusGroup: g, deadlineAt: deadline, completedAt: done, overdue, createdAt: '2026-11-01T01:00:00Z', ...person });
  const r = buildTasks([t('1', 'done', '2026-11-10T10:00:00Z', '2026-11-09T10:00:00Z'), t('2', 'done', '2026-11-10T10:00:00Z', '2026-11-12T10:00:00Z'), t('3', 'doing', '2026-11-02T10:00:00Z', null, true)], ctx());
  assert.equal(card(r, 'ontime'), 50); assert.equal(card(r, 'overdue'), 1); assert.equal(card(r, 'done'), 2);
  assert.equal(card(buildTasks([], ctx()), 'ontime'), null);
});
test('CSKH: thời gian phản hồi/xử lý trung bình và quá hạn', () => {
  const k = (id: string, status: string, rec: string, first: string | null, res: string | null, due: string | null) => ({ id, code: id, title: id, status, statusLabel: status, priorityLabel: 'Cao', customerName: 'K', assigneeName: 'A', receivedAt: rec, firstRespondedAt: first, resolvedAt: res, resolveDueAt: due });
  const r = buildCare([k('1', 'resolved', '2026-11-05T01:00:00Z', '2026-11-05T01:30:00Z', '2026-11-05T03:00:00Z', null), k('2', 'in_progress', '2026-11-06T01:00:00Z', null, null, '2026-11-07T01:00:00Z')], ctx());
  assert.equal(card(r, 'resp'), 30); assert.equal(card(r, 'solve'), 120); assert.equal(card(r, 'late'), 1); assert.equal(card(r, 'rate'), 50);
});
test('khách hàng: khách mới theo kỳ & so sánh kỳ trước', () => {
  const c = (id: string, createdAt: string) => ({ id, code: id, name: id, groupName: '', source: 'Web', industry: '', status: 'active', isVip: false, createdAt, ...person });
  const r = buildCustomers([c('1', '2026-11-02'), c('2', '2026-10-02'), c('3', '2026-10-03'), c('4', '2026-09-01')], ctx());
  assert.equal(card(r, 'total'), 4); assert.equal(card(r, 'new'), 1); assert.equal(r.cards.find(x => x.key === 'new')!.prev, 2);
});

test('lọc theo thẻ: rỗng = tất cả; a+b = phải đủ cả hai', () => {
  assert.ok(matchTag(['a'], '')); assert.ok(matchTag(['a', 'b'], 'a+b')); assert.ok(!matchTag(['a'], 'a+b'));
});
test('xuất: chống CSV injection, escape dấu phẩy/ngoặc kép, ngày dd/MM/yyyy, số thô', () => {
  assert.equal(safeCell('=1+1'), "'=1+1"); assert.equal(safeCell('Bình thường'), 'Bình thường');
  const m = toMatrix([{ key: 'a', label: 'Tên', format: 'text' }, { key: 'b', label: 'Tiền', format: 'vnd' }, { key: 'c', label: 'Ngày', format: 'date' }], [{ cells: { a: '=HYPERLINK("x")', b: 1500000, c: '2026-11-05' } }, { cells: { a: 'A, "B"', b: null, c: null } }]);
  assert.deepEqual(m[1], ["'=HYPERLINK(\"x\")", '1500000', '05/11/2026']);
  const csv = toCsv(m); assert.ok(csv.startsWith('﻿')); assert.ok(csv.includes('"A, ""B"""'));
});
test('công việc: biểu đồ theo khách hàng và lọc bằng thẻ khách hàng', () => {
  const t = (id: string, cus: string) => ({ id, code: id, title: id, customerName: cus, status: 'Đang thực hiện', statusGroup: 'doing', deadlineAt: null, completedAt: null, overdue: false, createdAt: '2026-11-01T01:00:00Z', ...person });
  const r = buildTasks([t('1', 'Công ty A'), t('2', 'Công ty A'), t('3', 'Công ty B'), t('4', '')], ctx());
  const ch = r.charts.find(c => c.key === 'cus')!;
  assert.deepEqual(ch.data.map(d => [d.name, d.value]), [['Công ty A', 2], ['Công ty B', 1]]);
  assert.equal(r.rows.filter(x => x.tags.includes('cus:Công ty A')).length, 2);
  assert.equal(r.charts.find(c => c.key === 'status')!.data[0].name, 'Đang thực hiện');
});
