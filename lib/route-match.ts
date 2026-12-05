// So khớp đường dẫn với danh sách trang đã có (hỗ trợ [id], [...slug], [[...slug]]).
export function routeExists(pathname: string, patterns: readonly string[]): boolean {
  const path = pathname.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  const segs = path.split('/').filter(Boolean);
  return patterns.some(p => {
    const ps = p.split('/').filter(Boolean);
    for (let i = 0; i < ps.length; i++) {
      const s = ps[i];
      if (/^\[\[\.\.\..+\]\]$/.test(s)) return true;                 // tuỳ chọn, nuốt phần còn lại
      if (/^\[\.\.\..+\]$/.test(s)) return segs.length > i;          // nuốt ≥ 1 đoạn còn lại
      if (i >= segs.length) return false;
      if (/^\[.+\]$/.test(s)) continue;                              // một đoạn bất kỳ
      if (s !== segs[i]) return false;
    }
    return ps.length === segs.length;
  });
}
