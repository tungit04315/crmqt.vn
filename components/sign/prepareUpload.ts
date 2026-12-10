import { cleanSignaturePixels, dataUrlBytes, fitWidth, SIG_OUT_MAX } from '@/lib/signature-core';

/** Đọc ảnh tải lên, thu nhỏ (≤ 900px rộng) để nhẹ, giữ PNG (giữ nền trong suốt)/JPEG; báo lỗi nếu vẫn quá lớn. */
export async function prepareUpload(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('Không đọc được ảnh. Vui lòng chọn ảnh PNG/JPG khác.')); i.src = url; });
    const { w, h } = fitWidth(img.naturalWidth, img.naturalHeight, 900), c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0, w, h);
    // Nền đồng đều (giấy, ảnh nền màu…) → làm trong suốt, chỉ giữ nét chữ ký; ảnh đã trong suốt / nền nhiễu thì giữ nguyên. Kết quả luôn là PNG để giữ độ trong suốt.
    let cleaned = false; try { const id = ctx.getImageData(0, 0, w, h); cleaned = cleanSignaturePixels(id.data, w, h); if (cleaned) ctx.putImageData(id, 0, 0); } catch { /* canvas bị chặn → dùng ảnh gốc */ }
    const png = cleaned || file.type === 'image/png'; if (!png) { ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); }
    let out = png ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.9);
    if (dataUrlBytes(out) > SIG_OUT_MAX) { // quá nặng → JPEG (không có độ trong suốt nên phải đặt lên nền trắng trước)
      const f = document.createElement('canvas'); f.width = w; f.height = h; const fx = f.getContext('2d')!; fx.fillStyle = '#fff'; fx.fillRect(0, 0, w, h); fx.drawImage(c, 0, 0); out = f.toDataURL('image/jpeg', 0.7);
    }
    if (dataUrlBytes(out) > SIG_OUT_MAX) throw new Error('Ảnh vẫn quá lớn sau khi thu nhỏ. Vui lòng chọn ảnh nhỏ hơn.'); return out;
  } finally { URL.revokeObjectURL(url); }
}

