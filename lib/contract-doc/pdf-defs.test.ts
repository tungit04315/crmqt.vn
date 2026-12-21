import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWebDocDefinition, buildSeoDocDefinition, buildTickDocDefinition } from './pdf-defs';
import { soTienBangChu } from './words';
import { calcTickAmounts } from './tick-model';
import type { PartyA, PartyB } from './types';

const A: PartyA = { companyName: 'Công ty A', taxCode: '0101', address: 'HN', representativeTitle: 'Ông', representativeName: 'Nguyễn Văn An', representativePosition: 'Giám đốc', phone: '0900', email: 'a@a.vn' };
const B: PartyB = { companyName: 'Công ty B', taxCode: '0202', address: 'HCM', representativeTitle: 'Bà', representativeName: 'Trần Thị Bình', representativePosition: 'Giám đốc', hotline: '1900', email: 'b@b.vn', bankAccount: '123', bankName: 'VCB' };
const base = { contractNumber: '120126A/HĐTK-WEB/01', signDate: '2026-01-12', signPlace: 'Hà Nội', partyA: A, partyB: B };
const text = (o: unknown): string => JSON.stringify(o);

test('soTienBangChu', () => {
  assert.match(soTienBangChu(1500000), /^Một triệu năm trăm nghìn đồng/i);
});

test('web: VAT gồm trong giá trị, 2 đợt 50/50', () => {
  const d = buildWebDocDefinition({ ...base, kind: 'web', content: { contractValue: 10800000, vatPercent: 8, demoDays: 7, acceptanceDays: 3, domainNote: 'x', hostingNote: 'y', extraServicesNote: 'z' } });
  const s = text(d);
  assert.ok(s.includes('800.000'), 'VAT = 10.8tr*8/108 = 800.000');
  assert.ok(s.includes('5.400.000'));
  assert.ok(s.includes('NGUYỄN VĂN AN') && s.includes('TRẦN THỊ BÌNH'));
  assert.equal((d as { pageSize: string }).pageSize, 'A4');
});

test('web: không tính năng thì đánh số khoản tiếp theo', () => {
  const d = buildWebDocDefinition({ ...base, kind: 'web', features: [{ name: 'Blog' }], content: { contractValue: 1, vatPercent: 8, demoDays: 1, acceptanceDays: 1, domainNote: '', hostingNote: '', extraServicesNote: '' } });
  assert.ok(text(d).includes('Danh mục tính năng website'));
});

test('seo: 3 đợt, đợt 3 là phần còn lại', () => {
  const d = buildSeoDocDefinition({ ...base, kind: 'seo', content: { contractValue: 10000000, vatIncluded: 'included', installments: [{ percent: 40, condition: 'ngay sau khi ký Hợp đồng' }, { percent: 30, condition: 'sau khi bàn giao m' }, { percent: 30, condition: 'sau khi nghiệm thu' }], lateInterestPercent: 0.05, acceptanceDays: 5, confidentialityYears: 2, freeRevisions: 2, keywordsScope: 'k', articleCount: 4, reportFrequency: 'tháng', timeline: '3 tháng' } });
  const s = text(d);
  assert.ok(s.includes('4.000.000') && s.includes('3.000.000'));
  assert.ok(s.includes('PHỤ LỤC 01'));
});

test('tick: VAT cộng thêm, tổng = phí + VAT', () => {
  const a = calcTickAmounts({ serviceFee: 10000000, vatPercent: 8 });
  assert.equal(a.total, 10800000);
  const d = buildTickDocDefinition({ ...base, kind: 'tick', content: { serviceFee: 10000000, vatPercent: 8, fanpageName: 'FP' } });
  assert.ok(text(d).includes('10.800.000'));
  assert.ok(Array.isArray((d as { content: unknown[] }).content));
});

test('seo: 1 đợt chỉ ghi "Thanh toán 100%", nhiều đợt mới có "Đợt n"', () => {
  const mk = (installments: { percent: number; condition: string }[]) => text(buildSeoDocDefinition({ ...base, kind: 'seo', content: { contractValue: 57600000, vatIncluded: 'excluded', installments, lateInterestPercent: 0.05, acceptanceDays: 5, confidentialityYears: 2, freeRevisions: 2, keywordsScope: 'k', articleCount: 4, reportFrequency: 'tháng', timeline: '3 tháng' } }));
  const one = mk([{ percent: 100, condition: 'ngay sau khi ký Hợp đồng' }]);
  assert.ok(one.includes('Thanh toán 100% giá trị Hợp đồng ngay sau khi ký Hợp đồng (57.600.000 VNĐ).')); assert.ok(!/Đợt 1:/.test(one));
  const three = mk([{ percent: 50, condition: 'x' }, { percent: 30, condition: 'y' }, { percent: 20, condition: 'z' }]);
  assert.ok(three.includes('Đợt 1: 50% x (28.800.000 VNĐ);') && three.includes('Đợt 3: 20% z (11.520.000 VNĐ).'));
});

test('web & tick: mặc định như cũ; 1 đợt chỉ ghi 100%; nhiều đợt liệt kê', () => {
  const web = (installments?: { percent: number; condition: string }[]) => text(buildWebDocDefinition({ ...base, kind: 'web', features: [], content: { installments, contractValue: 10000000, vatPercent: 8, demoDays: 1, acceptanceDays: 1, domainNote: '', hostingNote: '', extraServicesNote: '' } }));
  const d = web(); assert.ok(d.includes('thành 02 đợt') && d.includes('Đợt 1: thanh toán 5.000.000'));
  const one = web([{ percent: 100, condition: 'ngay sau khi ký' }]); assert.ok(one.includes('100% Tổng giá trị Hợp đồng') && !one.includes('Đợt 1: thanh toán'));
  const three = web([{ percent: 40, condition: 'a' }, { percent: 30, condition: 'b' }, { percent: 30, condition: 'c' }]); assert.ok(three.includes('thành 03 đợt') && three.includes('Đợt 3: thanh toán 3.000.000'));
  const tick = (installments?: { percent: number; condition: string }[]) => text(buildTickDocDefinition({ ...base, kind: 'tick', content: { installments, serviceFee: 10000000, vatPercent: 8, fanpageName: 'FP' } }));
  assert.ok(tick().includes('tương ứng 100% giá trị Hợp đồng ngay sau khi Hợp đồng có hiệu lực'));
  const t2 = tick([{ percent: 50, condition: 'x' }, { percent: 50, condition: 'y' }]); assert.ok(t2.includes('thành 02 đợt') && t2.includes('Đợt 2: 50% y (5.400.000 VNĐ).'));
});

// Khối chữ ký: tên người ký phải kèm khoảng trống phía dưới để phần đóng dấu xác thực (pdf-stamp) nằm DƯỚI tên, không đè lên.
import { SIG_LAYOUT, SIG_ID } from './pdf-defs';
function findSig(o: unknown): unknown { if (!o || typeof o !== 'object') return null; if ((o as { id?: string }).id === SIG_ID) return o; for (const v of Object.values(o as object)) { const r = findSig(v); if (r) return r; } return null; }
const nameMargins = (o: unknown, name: string): number[][] => { const out: number[][] = []; const walk = (x: unknown) => { if (!x || typeof x !== 'object') return; const n = x as { text?: unknown; margin?: number[] }; if (n.text === name && n.margin) out.push(n.margin); for (const v of Object.values(x as object)) walk(v); }; walk(o); return out; };
const webC = { contractValue: 10800000, vatPercent: 8, demoDays: 7, acceptanceDays: 3, domainNote: 'x', hostingNote: 'y', extraServicesNote: 'z' };
test('khối chữ ký chừa chỗ dưới tên ở cả 3 mẫu', () => {
  const defs = [
    buildWebDocDefinition({ ...base, kind: 'web', content: webC }),
    buildTickDocDefinition({ ...base, kind: 'tick', content: { serviceFee: 10000000, vatPercent: 8, fanpageName: 'FP' } }),
  ];
  for (const d of defs) {
    const sig = findSig(d); assert.ok(sig, 'có khối SIG_ID');
    for (const n of ['NGUYỄN VĂN AN', 'TRẦN THỊ BÌNH']) { const m = nameMargins(sig, n); assert.ok(m.length === 1 && m[0][3] === SIG_LAYOUT.evidenceReserve, `tên ${n} có margin dưới = evidenceReserve`); }
  }
});

test('seo: phạm vi từ khóa dạng HTML dựng danh sách/đậm ở Phụ lục; dạng văn bản thuần giữ cách cũ', () => {
  const mk = (keywordsScope: string) => text(buildSeoDocDefinition({ ...base, kind: 'seo', content: { contractValue: 10000000, vatIncluded: 'included', installments: [{ percent: 40, condition: 'ngay sau khi ký Hợp đồng' }, { percent: 30, condition: 'sau khi bàn giao m' }, { percent: 30, condition: 'sau khi nghiệm thu' }], lateInterestPercent: 0.05, acceptanceDays: 3, confidentialityYears: 2, freeRevisions: 2, keywordsScope, articleCount: 10, reportFrequency: 'Hàng tháng', timeline: '6 tháng' } } as never));
  const h = mk('<p><strong>Nhóm 1</strong></p><ul><li><p>seo hcm</p></li><li><p>✓ seo web</p></li></ul>');
  assert.ok(h.includes('Danh mục từ khóa/nhóm chủ đề:') && h.includes('"ul"') && h.includes('"bold":true') && h.includes('seo hcm') && h.includes('√ seo web'));
  assert.ok(mk('seo hcm, seo web').includes('Danh mục từ khóa/nhóm chủ đề: seo hcm, seo web'));
});

test('seo: yêu cầu đặc biệt dạng HTML dựng định dạng; trống → “Không có”', () => {
  const mk = (specialRequirements?: string) => text(buildSeoDocDefinition({ ...base, kind: 'seo', content: { contractValue: 10000000, vatIncluded: 'included', installments: [{ percent: 40, condition: 'ngay sau khi ký Hợp đồng' }, { percent: 30, condition: 'sau khi bàn giao m' }, { percent: 30, condition: 'sau khi nghiệm thu' }], lateInterestPercent: 0.05, acceptanceDays: 3, confidentialityYears: 2, freeRevisions: 2, keywordsScope: 'a', articleCount: 10, reportFrequency: 'Hàng tháng', timeline: '6 tháng', specialRequirements } } as never));
  assert.ok(mk('<ul><li><p>Báo cáo tuần</p></li></ul>').includes('Yêu cầu đặc biệt khác:') && mk('<ul><li><p>Báo cáo tuần</p></li></ul>').includes('"ul"'));
  assert.ok(mk().includes('Yêu cầu đặc biệt khác: Không có')); assert.ok(mk('Không có').includes('Yêu cầu đặc biệt khác: Không có'));
});
