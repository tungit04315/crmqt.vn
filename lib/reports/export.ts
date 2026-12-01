// Dựng dữ liệu xuất (CSV / ma trận Excel / định nghĩa PDF) từ kết quả báo cáo. Hàm thuần.
import type { Cell, Column, Fmt, ReportResult } from './types';
import { chartsContent } from './pdf-charts';

export const fmtNumber = (n: number) => n.toLocaleString('vi-VN');
export function fmtValue(v: Cell | undefined, f: Fmt): string {
  if (v === null || v === undefined || v === '') return '';
  if (typeof v === 'string') return f === 'date' ? v.split('-').reverse().join('/') : v;
  switch (f) { case 'vnd': return `${fmtNumber(v)} ₫`; case 'pct': return `${v}%`; case 'days': return `${v} ngày`; case 'min': return v >= 60 ? `${Math.floor(v / 60)} giờ ${Math.round(v % 60)} phút` : `${v} phút`; default: return fmtNumber(v); }
}
export const compactVnd = (n: number) => (Math.abs(n) >= 1e9 ? `${(Math.round((n / 1e9) * 100) / 100).toLocaleString('vi-VN')} tỷ` : Math.abs(n) >= 1e6 ? `${(Math.round((n / 1e6) * 10) / 10).toLocaleString('vi-VN')} triệu` : `${n.toLocaleString('vi-VN')} ₫`);
const fmtDate = (d: string) => d.split('-').reverse().join('/');
/** Chống CSV/Excel injection: ô văn bản bắt đầu bằng = + - @ (hoặc tab/CR) được chèn dấu nháy đơn phía trước. */
export const safeCell = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);
/** Ma trận xuất: hàng 0 = tiêu đề cột. Số tiền/số lượng giữ dạng số thô (không đơn vị) để Excel tính toán được. */
export function toMatrix(cols: Column[], rows: { cells: Record<string, Cell> }[]): string[][] {
  const raw = (v: Cell | undefined, f: Fmt) => (v === null || v === undefined ? '' : typeof v === 'number' ? String(v) : f === 'date' ? fmtDate(v) : safeCell(v));
  return [cols.map(c => safeCell(c.label)), ...rows.map(r => cols.map(c => raw(r.cells[c.key], c.format)))];
}
const q = (s: string) => (/[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
export const toCsv = (m: string[][]) => '﻿' + m.map(r => r.map(q).join(',')).join('\r\n');
export const reportFileName = (key: string, r: { from: string; to: string }, ext: string) => `bao-cao-${key}-${r.from}_${r.to}.${ext}`;

/** Định nghĩa pdfmake: tiêu đề, tên doanh nghiệp, kỳ, người xuất, thời gian tạo, thẻ chỉ số, bảng dữ liệu (tối đa `maxRows` dòng). */
export function pdfDefinition(r: ReportResult, meta: { company: string; by: string; at: string }, rows: { cells: Record<string, Cell> }[], maxRows = 500): Record<string, unknown> {
  const cols = r.columns.slice(0, 9), shown = rows.slice(0, maxRows);
  return {
    pageSize: 'A4', pageOrientation: 'landscape', pageMargins: [28, 32, 28, 32], defaultStyle: { font: 'Roboto', fontSize: 8 },
    footer: (page: number, pages: number) => ({ text: `Trang ${page}/${pages}`, alignment: 'right', margin: [0, 8, 28, 0], fontSize: 7, color: '#64748b' }),
    content: [
      { text: meta.company, fontSize: 9, color: '#475569' },
      { text: r.title, fontSize: 16, bold: true, color: '#0f172a', margin: [0, 2, 0, 2] },
      { text: `Kỳ báo cáo: ${fmtDate(r.range.from)} – ${fmtDate(r.range.to)}  ·  Xuất bởi: ${meta.by}  ·  Lúc: ${meta.at}`, fontSize: 8, color: '#475569', margin: [0, 0, 0, 8] },
      { table: { widths: r.cards.map(() => '*'), body: [r.cards.map(c => ({ stack: [{ text: c.label, fontSize: 7, color: '#64748b' }, { text: c.value === null ? '—' : fmtValue(c.value, c.format), bold: true, fontSize: 10 }], margin: [2, 2, 2, 2] }))] }, layout: 'lightHorizontalLines', margin: [0, 0, 0, 8] },
      ...chartsContent(r.charts, 842 - 56),
      { pageBreak: r.charts.length ? 'before' : undefined, text: `Dữ liệu chi tiết (${shown.length}${rows.length > shown.length ? ` / ${rows.length} dòng — PDF chỉ in ${maxRows} dòng đầu, dùng Excel/CSV để lấy đủ` : ' dòng'})`, bold: true, margin: [0, 8, 0, 4] },
      { table: { headerRows: 1, widths: cols.map(() => 'auto'), body: [cols.map(c => ({ text: c.label, bold: true, fillColor: '#e2e8f0' })), ...shown.map(x => cols.map(c => ({ text: fmtValue(x.cells[c.key], c.format), alignment: c.format === 'vnd' || c.format === 'int' ? 'right' : 'left' })))] }, layout: 'lightHorizontalLines' },
      ...(r.notes.length ? [{ text: 'Ghi chú', bold: true, margin: [0, 8, 0, 2] }, { ul: r.notes, fontSize: 7, color: '#475569' }] : []),
    ],
  };
}
