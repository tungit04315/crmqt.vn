// Mã hóa trường nhạy cảm (số tài khoản, CCCD) trước khi lưu: AES-256-GCM, khóa từ biến môi trường HR_ENCRYPTION_KEY (không bao giờ nằm trong mã nguồn).
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { HttpError } from './errors';

const key = () => {
  const k = process.env.HR_ENCRYPTION_KEY;
  if (!k || k.length < 16) throw new HttpError(503, 'no-key', 'Chưa cấu hình khóa mã hóa HR_ENCRYPTION_KEY trên máy chủ (cần để lưu số tài khoản / CCCD).');
  return createHash('sha256').update(`hr-field:${k}`).digest();
};
export function encryptField(plain: string): string {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key(), iv), enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return `v1.${iv.toString('base64')}.${c.getAuthTag().toString('base64')}.${enc.toString('base64')}`;
}
export function decryptField(s: string): string {
  const [v, iv, tag, enc] = s.split('.');
  if (v !== 'v1' || !iv || !tag || !enc) throw new HttpError(500, 'bad-cipher', 'Dữ liệu mã hóa không hợp lệ.');
  const d = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64')); d.setAuthTag(Buffer.from(tag, 'base64'));
  try { return Buffer.concat([d.update(Buffer.from(enc, 'base64')), d.final()]).toString('utf8'); } catch { throw new HttpError(500, 'bad-cipher', 'Không giải mã được (sai khóa HR_ENCRYPTION_KEY?).'); }
}
