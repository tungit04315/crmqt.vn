// Tìm kiếm toàn hệ thống — HÀM THUẦN: không phân biệt hoa/thường và dấu tiếng Việt; mọi từ khóa đều phải khớp (AND); mã khớp đầu được xếp trước.
export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
export const tokens = (q: string) => fold(q).split(/\s+/).filter(Boolean).slice(0, 6);
/** Điểm khớp: 0 = không khớp; mã trùng hẳn 4, mã bắt đầu bằng 3, tiêu đề bắt đầu bằng 2, khớp ở bất kỳ trường nào 1. */
export function score(q: string, code: string, title: string, extra: string[] = []): number {
  const t = tokens(q); if (!t.length) return 0;
  const c = fold(code), ti = fold(title), all = [c, ti, ...extra.map(fold)].join(' ');
  if (!t.every(x => all.includes(x))) return 0;
  const whole = fold(q).trim();
  return c === whole ? 4 : c.startsWith(whole) ? 3 : ti.startsWith(whole) ? 2 : 1;
}
export const MIN_QUERY = 2;
export const cleanQuery = (q: unknown) => (typeof q === 'string' ? q.trim().slice(0, 80) : '');
