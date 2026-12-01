import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { chartBlock, chartsContent, sector } from './pdf-charts';
import { pdfDefinition } from './export';
import type { Chart } from './types';

const days = Array.from({ length: 30 }, (_, i) => ({ name: `${i + 1}/11`, value: (i % 7) * 1_000_000 }));
const ch = (kind: Chart['kind'], data: Chart['data'], o: Partial<Chart> = {}): Chart => ({ key: 'k', title: `T-${kind}`, kind, unit: 'vnd', data, ...o });
const json = (x: unknown) => JSON.stringify(x);
const walk = (n: unknown, f: (o: Record<string, unknown>) => void) => { if (Array.isArray(n)) n.forEach(x => walk(x, f)); else if (n && typeof n === 'object') { f(n as Record<string, unknown>); Object.values(n).forEach(x => walk(x, f)); } };

describe('biểu đồ trong PDF', () => {
  it('mọi loại biểu đồ không sinh NaN/Infinity/null toạ độ', () => {
    for (const k of ['bar', 'line', 'area', 'donut', 'hbar'] as const) { const s = json(chartBlock(ch(k, k === 'donut' || k === 'hbar' ? [{ name: 'A', value: 3 }, { name: 'B', value: 1 }] : days), 380)); assert.ok(!/NaN|Infinity|null/.test(s), k); }
  });
  it('dữ liệu rỗng/toàn 0 → thông báo "Chưa có dữ liệu", không vẽ hình', () => {
    const s = json(chartBlock(ch('bar', [{ name: 'a', value: 0 }]), 380)); assert.match(s, /Chưa có dữ liệu trong kỳ/); assert.ok(!s.includes('"canvas"'));
    assert.match(json(chartBlock(ch('donut', []), 380)), /Chưa có dữ liệu/);
  });
  it('cột ngang: tối đa 10 dòng, thanh không vượt bề rộng, nhãn dài được cắt', () => {
    const data = Array.from({ length: 15 }, (_, i) => ({ name: 'Tên rất dài '.repeat(5) + i, value: 100 - i }));
    const b = chartBlock(ch('hbar', data), 380) as { stack: { columns: { width: number; canvas?: { w: number }[] }[] }[] }, rows = b.stack.filter(x => x.columns);
    assert.equal(rows.length, 10);
    for (const r of rows) { const bar = r.columns[1]; for (const e of bar.canvas!) assert.ok(e.w <= bar.width + 0.01); }
    assert.match(json(rows[0]), /…/);
  });
  it('donut: phần trăm đúng, gộp mục thứ 9 trở đi vào "Khác", tổng % ≈ 100', () => {
    const data = Array.from({ length: 12 }, (_, i) => ({ name: `M${i}`, value: 12 - i }));
    const s = json(chartBlock(ch('donut', data, { unit: 'int' }), 380)); assert.match(s, /Khác/);
    const pcts = [...s.matchAll(/· ([\d.]+)%/g)].map(m => Number(m[1])); assert.equal(pcts.length, 9); assert.ok(Math.abs(pcts.reduce((a, b) => a + b, 0) - 100) < 0.6);
  });
  it('donut một mục vẫn vẽ vòng đầy đủ; cung tròn nằm trong vòng ngoài', () => {
    const one = chartBlock(ch('donut', [{ name: 'A', value: 5 }], { unit: 'int' }), 380); let polys = 0; walk(one, o => { if (o.type === 'polyline') polys++; }); assert.equal(polys, 1);
    for (const p of sector(52, 52, 29, 50, 0, 3)) assert.ok(Math.hypot(p.x - 52, p.y - 52) <= 50.1 && Math.hypot(p.x - 52, p.y - 52) >= 28.9);
  });
  it('hai chuỗi: giá trị "a / b" và chú thích màu', () => {
    const s = json(chartBlock(ch('hbar', [{ name: 'An', value: 10, value2: 2 }], { unit: 'int', seriesNames: ['Hoàn thành', 'Quá hạn'] }), 380)); assert.match(s, /10 \/ 2/); assert.match(s, /Hoàn thành \(xanh\) \/ Quá hạn \(tím\)/);
  });
  it('lưới 2 cột: n biểu đồ → ceil(n/2) hàng; không biểu đồ → không có tiêu đề', () => {
    const c = Array.from({ length: 5 }, () => ch('bar', days)); const out = chartsContent(c, 786); assert.equal(out.length, 1 + 3); assert.deepEqual(chartsContent([], 786), []);
  });
  it('khối biểu đồ không bị tách giữa hai trang', () => { assert.equal((chartBlock(ch('bar', days), 380) as { unbreakable: boolean }).unbreakable, true); });
});
describe('pdfDefinition có biểu đồ', () => {
  const r = { key: 'x', title: 'B', description: '', range: { from: '2026-11-01', to: '2026-11-30' }, prev: { from: '2026-10-01', to: '2026-10-31' }, partial: false, notes: [], generatedAt: '2026-12-01T00:00:00.000Z', cards: [], charts: [ch('bar', days)], columns: [{ key: 'c', label: 'Mã', format: 'text' as const }], rows: [{ cells: { c: 'a' }, href: null, tags: [] }] };
  it('chèn mục Biểu đồ trước bảng, bảng bắt đầu ở trang mới', () => {
    const d = pdfDefinition(r, { company: 'C', by: 'U', at: 'now' }, r.rows) as { content: Record<string, unknown>[] }, i = d.content.findIndex(x => x.text === 'Biểu đồ'), t = d.content.findIndex(x => typeof x.text === 'string' && (x.text as string).startsWith('Dữ liệu chi tiết'));
    assert.ok(i >= 0 && t > i); assert.equal(d.content[t].pageBreak, 'before');
  });
  it('không có biểu đồ → bố cục cũ, không ngắt trang thừa', () => {
    const d = pdfDefinition({ ...r, charts: [] }, { company: 'C', by: 'U', at: 'now' }, r.rows) as { content: Record<string, unknown>[] }; assert.ok(!d.content.some(x => x.text === 'Biểu đồ')); assert.equal(d.content.find(x => typeof x.text === 'string' && (x.text as string).startsWith('Dữ liệu chi tiết'))!.pageBreak, undefined);
  });
});
