// CSV mở được bằng Excel (UTF-8 có BOM, phân cách bằng dấu phẩy). HÀM THUẦN.
const RAW = '\u0001'; // đánh dấu ô đã định dạng sẵn (không chống công thức)
const needsQuote = /[",\r\n;]/;
/** Ô văn bản: chống chèn công thức (=,+,-,@) và đặt trong ngoặc kép khi cần. */
export function cell(v: string | number | null | undefined): string {
  if (v == null) return '';
  if (typeof v === 'string' && v.startsWith(RAW)) return v.slice(1);
  if (typeof v === 'number') return String(v);
  let s = v.replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t]/.test(s)) s = `'${s}`;
  return needsQuote.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
/** Ô số tài khoản: giữ nguyên số 0 đầu khi mở bằng Excel (chỉ nhận chữ số / chữ cái). */
export const textCell = (v: string) => (/^[0-9A-Za-z]+$/.test(v) ? `${RAW}="${v}"` : cell(v));
export const toCsv = (rows: (string | number | null | undefined)[][]) => `﻿${rows.map(r => r.map(cell).join(',')).join('\r\n')}\r\n`;
export const noAccent = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
