import { cleanAccount, resolveBank } from '../vietqr-core';
import { signQrToken } from '../vietqr-token';
import { signConfig } from './sign-config';

export const qrSecret = () => process.env.QR_SECRET || process.env.FIREBASE_PRIVATE_KEY || '';
/** Liên kết ảnh QR thanh toán (số tiền điền sẵn, không có nội dung chuyển khoản). null nếu thiếu cấu hình hoặc không nhận diện được ngân hàng. */
export function qrImageUrl(bankName: string, bankAccount: string, amount: number, env: Record<string, string | undefined> = process.env): string | null {
  const base = signConfig(env).baseUrl, secret = env.QR_SECRET || env.FIREBASE_PRIVATE_KEY || '', bank = resolveBank(bankName), account = cleanAccount(bankAccount);
  if (!base || !secret || !bank || !/^[0-9A-Za-z]{1,19}$/.test(account) || !Number.isInteger(amount) || amount <= 0) return null;
  return `${base}/api/qr/${signQrToken(secret, { bin: bank.bin, account, amount })}`;
}
