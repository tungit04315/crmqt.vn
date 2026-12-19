// Nén ảnh ngay trên trình duyệt: đổi sang WebP (hoặc JPEG nếu trình duyệt không mã hóa được WebP), thu nhỏ cho tới khi nhẹ.
export const IMG_MAX_SIDE = 1600, IMG_TARGET_BYTES = 250_000, IMG_MAX_INPUT = 15 * 1024 * 1024;
/** Kích thước mới sao cho cạnh dài nhất ≤ max (giữ tỉ lệ, không phóng to). */
export function scaleToFit(w: number, h: number, max: number): { w: number; h: number } {
  const k = Math.min(1, max / Math.max(w, h)); return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}
/** Ước lượng byte của data URL base64 */
export const dataUrlBytes = (u: string) => Math.floor((u.length - u.indexOf(',') - 1) * 0.75);

export interface Compressed { dataUrl: string; bytes: number; width: number; height: number; type: 'image/webp' | 'image/jpeg' }
const blobOf = (c: HTMLCanvasElement, type: string, q: number) => new Promise<Blob | null>(res => c.toBlob(res, type, q));
const toDataUrl = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error('Không đọc được ảnh.')); r.readAsDataURL(b); });

export async function compressImage(file: File, target = IMG_TARGET_BYTES): Promise<Compressed> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') throw new Error('Chỉ chọn tệp ảnh PNG, JPG, WebP hoặc GIF.');
  if (file.size > IMG_MAX_INPUT) throw new Error('Ảnh quá lớn (tối đa 15 MB).');
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Error('Không đọc được ảnh này.'); });
  try {
    let { w, h } = scaleToFit(bmp.width, bmp.height, IMG_MAX_SIDE), q = 0.85, type: 'image/webp' | 'image/jpeg' = 'image/webp', best: Blob | null = null;
    for (let i = 0; i < 12; i++) {
      const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); if (!g) throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');
      if (type === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); }
      g.drawImage(bmp, 0, 0, w, h);
      let b = await blobOf(c, type, q);
      if (b && type === 'image/webp' && b.type !== 'image/webp') { type = 'image/jpeg'; b = await blobOf(c, type, q); } // Safari cũ không mã hóa WebP
      if (!b) throw new Error('Không nén được ảnh.');
      best = b; if (b.size <= target) break;
      if (q > 0.55) q -= 0.15; else { const n = scaleToFit(w, h, Math.round(Math.max(w, h) * 0.8)); w = n.w; h = n.h; }
    }
    return { dataUrl: await toDataUrl(best!), bytes: best!.size, width: w, height: h, type };
  } finally { bmp.close(); }
}

/** Ảnh thu nhỏ cho thư viện (cạnh dài ≤ side, WebP/JPEG ≤ ~10 KB) từ một data URL đã nén. */
export async function makeThumb(dataUrl: string, side = 180, maxChars = 12_000): Promise<string> {
  const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Không tạo được ảnh thu nhỏ.')); i.src = dataUrl; });
  let s = side, q = 0.7, out = '';
  for (let k = 0; k < 8; k++) {
    const { w, h } = scaleToFit(img.naturalWidth, img.naturalHeight, s), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); if (!g) throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
    out = c.toDataURL('image/webp', q); if (!out.startsWith('data:image/webp')) out = c.toDataURL('image/jpeg', q);
    if (out.length <= maxChars) return out; if (q > 0.4) q -= 0.15; else s = Math.round(s * 0.8);
  }
  return out;
}
