// Email nhắc thanh toán gửi khách (HTML dựng bằng hàm thuần; mọi dữ liệu động đều được escape). Mẫu EmailJS chỉ cần {{to_email}}, {{subject}}, {{{html_body}}}.
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const vnd = (n: number) => `${n.toLocaleString('vi-VN')} ₫`;
const dmy = (s: string | null) => (s ? s.split('-').reverse().join('/') : '');
const row = (k: string, v: string) => `<tr><td style="padding:4px 12px 4px 0;color:#64748b;vertical-align:top">${esc(k)}</td><td style="padding:4px 0"><b>${esc(v)}</b></td></tr>`;
export interface Seller { name: string; address: string; phone: string; email: string; bankName: string; bankAccount: string; bankHolder: string }
export function reminderEmail(p: { customerName: string; contractCode: string; label: string; remaining: number; dueDate: string | null; overdueDays: number; seller: Seller; qrUrl?: string | null }) {
  const late = p.overdueDays > 0, s = p.seller;
  const intro = late ? `Theo ghi nhận của chúng tôi, khoản thanh toán dưới đây đã quá hạn ${p.overdueDays} ngày.` : 'Chúng tôi xin nhắc quý khách khoản thanh toán sắp đến hạn dưới đây.';
  const bank = s.bankAccount ? `<p style="font-size:14px">Thông tin chuyển khoản: <b>${esc(s.bankAccount)}</b> — ${esc(s.bankName)}${s.bankHolder ? ` — ${esc(s.bankHolder)}` : ''}<br>Nội dung: <b>${esc(p.contractCode)}</b></p>` : '';
  const qr = p.qrUrl ? `<div style="margin:14px 0;text-align:center"><img src="${esc(p.qrUrl)}" width="200" height="200" alt="Mã QR thanh toán" style="display:inline-block;border:1px solid #e2e8f0;border-radius:8px;padding:6px;background:#fff"><div style="font-size:12px;color:#475569;margin-top:4px">Quét bằng ứng dụng ngân hàng — số tiền ${esc(vnd(p.remaining))} đã điền sẵn</div></div>` : '';
  return { subject: `${late ? '[Quá hạn] ' : ''}Nhắc thanh toán hợp đồng ${p.contractCode}`, html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a"><h2 style="margin:0 0 16px;font-size:20px">Nhắc thanh toán</h2>
<p>Kính gửi <b>${esc(p.customerName)}</b>,</p><p>${intro}</p><table style="font-size:14px;border-collapse:collapse">${row('Hợp đồng', p.contractCode)}${row('Đợt thanh toán', p.label)}${row('Số tiền còn phải thanh toán', vnd(p.remaining))}${p.dueDate ? row('Hạn thanh toán', dmy(p.dueDate)) : ''}</table>${bank}${qr}
<p style="font-size:13px;color:#475569">Nếu quý khách đã thanh toán, vui lòng bỏ qua email này hoặc phản hồi để chúng tôi đối soát.</p>
<p style="margin:20px 0 0;padding-top:12px;border-top:1px solid #e2e8f0;font-size:13px;color:#475569"><b>${esc(s.name)}</b><br>${esc(s.address)}<br>Điện thoại: ${esc(s.phone)} · Email: ${esc(s.email)}</p></div>` };
}
