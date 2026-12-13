// Logic thuần của tích hợp Zalo Bot (không import Firebase): mã liên kết, đọc payload webhook, soạn tin nhắc việc.
import { createHash, randomInt } from 'node:crypto';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // bỏ ký tự dễ nhầm (0/O, 1/I)
export const LINK_TTL_MS = 15 * 60_000;
export const newLinkCode = (rnd: (n: number) => number = randomInt): string => Array.from({ length: 6 }, () => CODE_CHARS[rnd(CODE_CHARS.length)]).join('');
/** Chuẩn hóa tin người dùng nhắn: chấp nhận “abc234”, “Mã: ABC 234”… */
export function codeFromText(text: string): string | null {
  const t = text.toUpperCase().replace(/[^A-Z0-9]/g, ''), m = t.match(new RegExp(`[${CODE_CHARS}]{6}$`));
  return m ? m[0] : null;
}
/** Khóa bí mật của webhook suy ra từ token bot (8–256 ký tự), không cần thêm biến môi trường. */
export const webhookSecret = (botToken: string): string => createHash('sha256').update(`zalo-webhook:${botToken}`).digest('hex');

export interface ZaloIncoming { chatId: string; text: string }
export function parseIncoming(raw: unknown): ZaloIncoming | null {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const r = (o.result && typeof o.result === 'object' ? o.result : o) as Record<string, unknown>;
  const m = (r.message && typeof r.message === 'object' ? r.message : null) as Record<string, unknown> | null;
  if (!m) return null;
  const chat = (m.chat && typeof m.chat === 'object' ? m.chat : {}) as Record<string, unknown>;
  const chatId = typeof chat.id === 'string' ? chat.id : typeof chat.id === 'number' ? String(chat.id) : '';
  const text = typeof m.text === 'string' ? m.text : '';
  if (!chatId || !text) return null;
  return { chatId, text: text.slice(0, 500) };
}
export function reminderText(i: { kind: 'before' | 'overdue'; code: string; title: string; deadlineText: string; minutesLeft: number; ownerName: string }, baseUrl: string, path: string): string {
  const left = i.minutesLeft >= 1440 ? `${Math.round(i.minutesLeft / 1440)} ngày` : i.minutesLeft >= 60 ? `${Math.round(i.minutesLeft / 60)} giờ` : `${Math.max(1, i.minutesLeft)} phút`;
  const head = i.kind === 'overdue' ? '⚠️ Công việc ĐÃ QUÁ HẠN' : `⏰ Công việc sắp đến hạn (còn khoảng ${left})`;
  return `${head}\n${i.code} – ${i.title}\nDeadline: ${i.deadlineText}\nNgười thực hiện: ${i.ownerName}${baseUrl ? `\n${baseUrl}${path}` : ''}`.slice(0, 2000);
}
