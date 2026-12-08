/** Thu nhỏ ảnh người dùng chọn thành ảnh vuông 256×256 (JPEG) dạng data URL, đủ nhẹ (≤ ~60 KB) để lưu thẳng vào hồ sơ — không cần dịch vụ lưu tệp riêng. */
export async function resizeAvatar(file: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Chỉ nhận ảnh JPG, PNG hoặc WebP.');
  if (file.size > 10 * 1024 * 1024) throw new Error('Ảnh quá lớn (tối đa 10 MB).');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Không đọc được ảnh.')); i.src = url; });
    const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'); if (!g) throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');
    const side = Math.min(img.width, img.height), sx = (img.width - side) / 2, sy = (img.height - side) / 2; // cắt vuông ở giữa
    g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); g.drawImage(img, sx, sy, side, side, 0, 0, S, S);
    for (const q of [0.85, 0.75, 0.65, 0.55, 0.45]) { const d = c.toDataURL('image/jpeg', q); if (d.length <= 60_000) return d; }
    throw new Error('Không thu nhỏ được ảnh đủ nhẹ. Hãy chọn ảnh khác.');
  } finally { URL.revokeObjectURL(url); }
}
