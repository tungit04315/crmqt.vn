// Mô tả dạng soạn thảo (Word) dùng chung: dòng hàng của báo giá. Lưu HTML đã làm sạch; dữ liệu cũ dạng văn bản thuần vẫn đọc được.
import { htmlToText, sanitizeHtml } from './training-sanitize';

export const MAX_DESC_HTML = 4000;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const looksLikeHtml = (s: string) => /<\/?(p|h[1-6]|ul|ol|li|div|br|strong|em|b|i|u|s|span|blockquote|pre|hr|a|mark|code|sub|sup)\b[^>]*>/i.test(s);
/** Văn bản thuần → HTML: mỗi dòng một đoạn (dòng trống bị bỏ). */
export const plainToHtml = (t: string) => t.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => `<p>${esc(l)}</p>`).join('');
/** HTML an toàn để hiển thị, cho cả mô tả cũ (văn bản thuần) lẫn mới (HTML). Rỗng nếu không có chữ. */
export function descHtml(desc: string): string {
  const h = looksLikeHtml(desc) ? sanitizeHtml(desc) : plainToHtml(desc);
  return htmlToText(h).trim() ? h : '';
}
export const descText = (desc: string) => htmlToText(descHtml(desc)).replace(/\s+/g, ' ').trim();
