// Logic thuần của khung ký: nét vẽ, phát hiện canvas trống, khung cắt, kiểm tra tệp ảnh tải lên. Không phụ thuộc DOM nên kiểm thử được bằng tsx.
export interface Pt { x: number; y: number }
/** Toạ độ và độ dày đã CHUẨN HOÁ theo bề rộng khung vẽ (0..1) để vẽ lại đúng khi đổi cỡ/xoay màn hình */
export interface Stroke { w: number; pts: Pt[] }

export const pathLength = (pts: Pt[]) => pts.reduce((s, p, i) => (i ? s + Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) : 0), 0);
/** Chấm nhỏ/vệt vô tình không tính là chữ ký: cần tổng độ dài nét ≥ minLen (đơn vị chuẩn hoá, mặc định ≈ 4% bề rộng khung) */
export const hasInk = (strokes: Stroke[], minLen = 0.04) => strokes.reduce((s, k) => s + pathLength(k.pts), 0) >= minLen;
export function inkBounds(strokes: Stroke[]): { x0: number; y0: number; x1: number; y1: number } | null {
  let b: { x0: number; y0: number; x1: number; y1: number } | null = null;
  for (const s of strokes) for (const p of s.pts) { const r = s.w / 2; b = b ? { x0: Math.min(b.x0, p.x - r), y0: Math.min(b.y0, p.y - r), x1: Math.max(b.x1, p.x + r), y1: Math.max(b.y1, p.y + r) } : { x0: p.x - r, y0: p.y - r, x1: p.x + r, y1: p.y + r }; }
  return b;
}
/** Điểm giữa hai điểm liên tiếp: vẽ đường cong bậc 2 qua các điểm giữa cho nét mượt */
export const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export const SIG_UPLOAD_MAX = 5 * 1024 * 1024, SIG_OUT_MAX = 1_000_000;
export const SIG_EXT = /\.(png|jpe?g)$/i;
export function validateUpload(f: { name: string; type: string; size: number }): string | null {
  if (!/^image\/(png|jpe?g)$/.test(f.type) || !SIG_EXT.test(f.name)) return 'Chỉ chấp nhận ảnh PNG, JPG hoặc JPEG.';
  if (f.size <= 0) return 'Tệp ảnh trống.';
  if (f.size > SIG_UPLOAD_MAX) return 'Ảnh quá lớn (tối đa 5MB).';
  return null;
}
export const fitWidth = (w: number, h: number, max: number) => (w <= max ? { w, h } : { w: max, h: Math.max(1, Math.round((h * max) / w)) });
/** Kích thước ước tính (byte) của data URL base64 sau khi giải mã */
export const dataUrlBytes = (u: string) => { const i = u.indexOf(','); const b = u.slice(i + 1); return Math.floor((b.length * 3) / 4) - (b.endsWith('==') ? 2 : b.endsWith('=') ? 1 : 0); };

// ---------------------------------------------------------------- Làm sạch nền ảnh chữ ký tải lên
/** Ảnh chữ ký chụp/tải lên thường có NỀN MÀU (giấy, tường, ảnh nền xanh…). Hàm này nhận RGBA thô (như canvas ImageData), nếu viền ảnh là một nền đồng đều
 *  thì làm nền TRONG SUỐT và chỉ giữ nét chữ ký: nền sáng → nét giữ màu mực gốc; nền tối/màu có nét sáng (vd chữ trắng trên nền xanh) → nét chuyển thành mực xanh đen.
 *  Ảnh đã có nền trong suốt, hoặc viền không đồng đều (ảnh chụp có nhiễu/họa tiết) thì GIỮ NGUYÊN để không phá ảnh. Trả về true nếu có thay đổi. Sửa trực tiếp `d`. */
export function cleanSignaturePixels(d: Uint8ClampedArray, w: number, h: number): boolean {
  if (w < 8 || h < 8 || d.length < w * h * 4) return false;
  const border: number[][] = [], step = Math.max(1, Math.floor(Math.max(w, h) / 80));
  const take = (x: number, y: number) => { const i = (y * w + x) * 4; border.push([d[i], d[i + 1], d[i + 2], d[i + 3]]); };
  for (let x = 0; x < w; x += step) { take(x, 0); take(x, h - 1); }
  for (let y = 0; y < h; y += step) { take(0, y); take(w - 1, y); }
  if (border.filter(p => p[3] < 200).length > border.length * 0.2) return false; // đã có nền trong suốt
  const med = (k: number) => { const a = border.map(p => p[k]).sort((x, y) => x - y); return a[a.length >> 1]; };
  const bg = [med(0), med(1), med(2)], dist = (r: number, g: number, b: number) => Math.max(Math.abs(r - bg[0]), Math.abs(g - bg[1]), Math.abs(b - bg[2]));
  const spread = border.reduce((s, p) => s + dist(p[0], p[1], p[2]), 0) / border.length;
  if (spread > 24) return false; // viền không đồng đều → không dám xoá nền
  const lum = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b, bgLum = lum(bg[0], bg[1], bg[2]), lightBg = bgLum >= 170;
  const LOW = 28, HIGH = 90; let changed = false;
  for (let i = 0; i < w * h * 4; i += 4) {
    const dd = dist(d[i], d[i + 1], d[i + 2]), a = dd <= LOW ? 0 : dd >= HIGH ? 1 : (dd - LOW) / (HIGH - LOW);
    if (!lightBg) { d[i] = 30; d[i + 1] = 27; d[i + 2] = 75; } // nền tối/màu: nét sáng → mực xanh đen (#1e1b4b)
    d[i + 3] = Math.round(a * d[i + 3]); changed = true;
  }
  return changed;
}
