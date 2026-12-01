// Vẽ biểu đồ vào PDF bằng hình vector của pdfmake (canvas) — không cần ảnh chụp nên chữ/hình sắc nét khi in. Hàm thuần, kiểm thử được.
import { fmtValue } from './export';
import type { Chart, ChartPoint } from './types';

type Node = Record<string, unknown>;
export const PDF_COLORS = ['#2563eb', '#06b6d4', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#64748b', '#14b8a6', '#ec4899'];
const INK = '#0f172a', MUTED = '#64748b', GRID = '#e2e8f0', TRACK = '#f1f5f9', MAX_ROWS = 10;
const num = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);
const f2 = (n: number) => Math.round(n * 100) / 100;
const ellip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const empty = (): Node => ({ text: 'Chưa có dữ liệu trong kỳ', italics: true, color: MUTED, fontSize: 8, margin: [0, 6, 0, 6] });
const hasData = (d: ChartPoint[]) => d.some(p => num(p.value) > 0 || num(p.value2 ?? 0) > 0);

/** Cột ngang: nhãn | thanh | giá trị. Có `value2` → thanh thứ hai mảnh hơn + giá trị dạng "a / b". */
function hbar(c: Chart, w: number): Node[] {
  const rows = c.data.slice(0, MAX_ROWS), two = rows.some(r => r.value2 !== undefined), max = Math.max(1, ...rows.map(r => Math.max(num(r.value), num(r.value2 ?? 0)))), labelW = 118, valW = two ? 92 : 78, barW = Math.max(40, w - labelW - valW - 8);
  return rows.map(r => {
    const a = f2((num(r.value) / max) * barW), b = f2((num(r.value2 ?? 0) / max) * barW), val = two ? `${fmtValue(r.value, c.unit)} / ${fmtValue(r.value2 ?? 0, c.unit)}` : fmtValue(r.value, c.unit);
    return { columnGap: 4, margin: [0, 1.5, 0, 1.5], columns: [
      { width: labelW, text: ellip(r.name, 24), fontSize: 7.5, color: INK },
      { width: barW, canvas: [{ type: 'rect', x: 0, y: 1, w: barW, h: two ? 11 : 8, color: TRACK }, { type: 'rect', x: 0, y: 1, w: Math.max(a, a > 0 ? 1 : 0), h: two ? 6 : 8, color: PDF_COLORS[0] }, ...(two ? [{ type: 'rect', x: 0, y: 8, w: Math.max(b, b > 0 ? 1 : 0), h: 4, color: PDF_COLORS[4] }] : [])] },
      { width: valW, text: val, fontSize: 7.5, bold: true, alignment: 'right', color: INK },
    ] };
  });
}

/** Cột đứng / đường / vùng theo thời gian: lưới 4 mức, trục X ghi nhãn đầu – giữa – cuối, ghi giá trị lớn nhất. */
function series(c: Chart, w: number): Node[] {
  const d = c.data, H = 88, padL = 2, W = Math.max(60, w - padL * 2), max = Math.max(1, ...d.map(p => num(p.value))), n = d.length, step = W / Math.max(1, n), bw = Math.max(1, Math.min(22, step * 0.7));
  const y = (v: number) => f2(H - (num(v) / max) * (H - 6)), x = (i: number) => f2(padL + step * i + step / 2);
  const grid: Node[] = [0, 1, 2, 3].map(i => ({ type: 'line', x1: padL, x2: padL + W, y1: f2(H - ((H - 6) * i) / 3), y2: f2(H - ((H - 6) * i) / 3), lineWidth: 0.5, lineColor: GRID }));
  const body: Node[] = c.kind === 'bar'
    ? d.map((p, i) => ({ type: 'rect', x: f2(x(i) - bw / 2), y: y(p.value), w: f2(bw), h: f2(H - y(p.value)), color: PDF_COLORS[0] }))
    : [...(c.kind === 'area' ? [{ type: 'polyline', closePath: true, color: '#bfdbfe', fillOpacity: 0.6, points: [{ x: x(0), y: H }, ...d.map((p, i) => ({ x: x(i), y: y(p.value) })), { x: x(n - 1), y: H }] }] : []),
       { type: 'polyline', lineWidth: 1.5, lineColor: PDF_COLORS[0], points: d.map((p, i) => ({ x: x(i), y: y(p.value) })) }];
  const lab = (t: string, al: string): Node => ({ text: t, fontSize: 6.5, color: MUTED, alignment: al });
  return [
    { text: `Cao nhất: ${fmtValue(Math.max(...d.map(p => num(p.value))), c.unit)}`, fontSize: 7, color: MUTED, margin: [0, 0, 0, 2] },
    { canvas: [...grid, ...body] },
    { columns: [lab(d[0]?.name ?? '', 'left'), lab(n > 2 ? d[Math.floor((n - 1) / 2)].name : '', 'center'), lab(n > 1 ? d[n - 1].name : '', 'right')], margin: [0, 2, 0, 0] },
  ];
}

/** Điểm trên cung tròn → đa giác nan quạt (pdfmake canvas không có cung tròn nên xấp xỉ bằng đoạn thẳng nhỏ). */
export function sector(cx: number, cy: number, r1: number, r2: number, a0: number, a1: number) {
  const segs = Math.max(2, Math.ceil(((a1 - a0) / (Math.PI * 2)) * 72)), pts: { x: number; y: number }[] = [];
  for (let i = 0; i <= segs; i++) { const a = a0 + ((a1 - a0) * i) / segs; pts.push({ x: f2(cx + r2 * Math.cos(a)), y: f2(cy + r2 * Math.sin(a)) }); }
  for (let i = segs; i >= 0; i--) { const a = a0 + ((a1 - a0) * i) / segs; pts.push({ x: f2(cx + r1 * Math.cos(a)), y: f2(cy + r1 * Math.sin(a)) }); }
  return pts;
}
/** Donut + chú giải (tên, giá trị, %). Gộp phần vượt quá 8 mục vào "Khác". */
function donut(c: Chart, w: number): Node[] {
  const sorted = c.data.filter(p => num(p.value) > 0), top = sorted.slice(0, 8), rest = sorted.slice(8).reduce((a, p) => a + num(p.value), 0), items = rest > 0 ? [...top, { name: 'Khác', value: rest }] : top, total = items.reduce((a, p) => a + p.value, 0), D = 104, R = D / 2 - 2;
  let a = -Math.PI / 2; const arcs: Node[] = items.length === 1
    ? [{ type: 'polyline', closePath: true, color: PDF_COLORS[0], points: sector(D / 2, D / 2, R * 0.58, R, 0, Math.PI * 2 - 0.0001) }]
    : items.map((p, i) => { const s = (p.value / total) * Math.PI * 2, pts = sector(D / 2, D / 2, R * 0.58, R, a, a + s); a += s; return { type: 'polyline', closePath: true, color: PDF_COLORS[i % PDF_COLORS.length], lineWidth: 0.6, lineColor: '#ffffff', points: pts }; });
  const legend: Node[] = items.map((p, i) => ({ columns: [{ width: 8, canvas: [{ type: 'rect', x: 0, y: 1.5, w: 6, h: 6, color: PDF_COLORS[i % PDF_COLORS.length] }] }, { width: '*', text: ellip(p.name, 26), fontSize: 7.5, color: INK }, { width: 96, text: `${fmtValue(p.value, c.unit)} · ${Math.round((p.value / total) * 1000) / 10}%`, fontSize: 7.5, alignment: 'right', color: INK, bold: true }], columnGap: 3, margin: [0, 1.5, 0, 1.5] }));
  return [{ columns: [{ width: D + 8, canvas: arcs }, { width: Math.max(80, w - D - 14), stack: legend, margin: [0, 4, 0, 0] }], columnGap: 6 }];
}

/** Một biểu đồ = tiêu đề + hình vẽ (không tách trang giữa chừng). `w` là bề rộng khả dụng (pt). */
export function chartBlock(c: Chart, w: number): Node {
  const stack: Node[] = [{ text: c.title, bold: true, fontSize: 9, color: INK, margin: [0, 0, 0, 4] }];
  if (!hasData(c.data)) stack.push(empty());
  else if (c.kind === 'donut') stack.push(...donut(c, w));
  else if (c.kind === 'hbar') stack.push(...hbar(c, w));
  else stack.push(...series(c, w));
  if (c.seriesNames?.[1] && hasData(c.data)) stack.push({ text: `${c.seriesNames[0]} (xanh) / ${c.seriesNames[1]} (tím)`, fontSize: 6.5, color: MUTED, margin: [0, 3, 0, 0] });
  return { unbreakable: true, stack, margin: [0, 0, 0, 10] };
}

/** Lưới 2 cột các biểu đồ. `usable` = bề rộng vùng nội dung của trang (pt). */
export function chartsContent(charts: Chart[], usable: number, gap = 24): Node[] {
  if (!charts.length) return [];
  const w = Math.floor((usable - gap) / 2), out: Node[] = [{ text: 'Biểu đồ', bold: true, fontSize: 10, margin: [0, 4, 0, 6] }];
  for (let i = 0; i < charts.length; i += 2) out.push({ columns: [chartBlock(charts[i], w), charts[i + 1] ? chartBlock(charts[i + 1], w) : { text: '' }], columnGap: gap });
  return out;
}
