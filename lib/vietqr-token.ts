// Liên kết ảnh QR có chữ ký (chỉ dùng phía máy chủ).
import { createHmac, timingSafeEqual } from 'node:crypto';
const b64 = (b: Buffer) => b.toString('base64url');
const mac = (secret: string, body: string) => b64(createHmac('sha256', `vietqr|${secret}`).update(body).digest()).slice(0, 24);
export function signQrToken(secret: string, p: { bin: string; account: string; amount: number }): string {
  const body = b64(Buffer.from(`${p.bin}|${p.account}|${p.amount}`, 'utf8')); return `${body}.${mac(secret, body)}`;
}
export function verifyQrToken(secret: string, token: string): { bin: string; account: string; amount: number } | null {
  const [body, sig] = token.split('.'); if (!body || !sig || token.split('.').length !== 2) return null;
  const want = Buffer.from(mac(secret, body)), got = Buffer.from(sig); if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  const [bin, account, amount] = Buffer.from(body, 'base64url').toString('utf8').split('|'), n = Number(amount);
  return /^\d{6}$/.test(bin ?? '') && /^[0-9A-Za-z]{1,19}$/.test(account ?? '') && Number.isInteger(n) && n >= 0 ? { bin, account, amount: n } : null;
}
