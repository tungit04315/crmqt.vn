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
export interface ReminderInfo {
  kind: 'before' | 'overdue'; code: string; title: string; deadlineText: string; minutesLeft: number; ownerName: string;
  priority?: string; type?: string; status?: string; progress?: number | null; startText?: string; assignerName?: string; collaborators?: string[];
  customer?: string; checklist?: { done: number; total: number } | null; description?: string; teamName?: string;
}
/** “2 ngày 3 giờ”, “5 giờ 20 phút”, “35 phút” — tối đa hai đơn vị liền kề cho dễ đọc. */
export function humanDuration(minutes: number): string {
  const m = Math.max(1, Math.round(Math.abs(minutes))), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mi = m % 60;
  if (d > 0) return h > 0 ? `${d} ngày ${h} giờ` : `${d} ngày`;
  if (h > 0) return mi > 0 && h < 6 ? `${h} giờ ${mi} phút` : `${h} giờ`;
  return `${mi} phút`;
}
const clip = (t: string, n: number) => { const x = t.replace(/\s+/g, ' ').trim(); return x.length > n ? `${x.slice(0, n - 1).trimEnd()}…` : x; };
/** Tin nhắc việc qua Zalo (văn bản thuần): tiêu đề nổi bật, thông tin chính, thời hạn, người liên quan, liên kết. Dòng nào không có dữ liệu thì bỏ. */
export function reminderText(i: ReminderInfo, baseUrl: string, path: string): string {
  const over = i.kind === 'overdue', line = '━━━━━━━━━━━━━━━';
  const head = over ? '🚨 CÔNG VIỆC ĐÃ QUÁ HẠN' : '⏰ CÔNG VIỆC SẮP ĐẾN HẠN';
  const when = over ? `đã quá hạn ${humanDuration(i.minutesLeft)}` : `còn khoảng ${humanDuration(i.minutesLeft)}`;
  const meta = [i.priority && `🔥 Ưu tiên: ${i.priority}`, i.type && `🏷 Loại: ${i.type}`].filter(Boolean).join('   ');
  const state = [i.status && `📊 Trạng thái: ${i.status}`, typeof i.progress === 'number' ? `Tiến độ ${i.progress}%` : ''].filter(Boolean).join(' · ');
  const rows = [
    head, line, `📌 ${i.code} – ${i.title}`, meta, state, line,
    i.startText ? `🗓 Bắt đầu: ${i.startText}` : '', `⏳ Deadline: ${i.deadlineText} (${when})`,
    `👤 Người thực hiện: ${i.ownerName}`, i.assignerName ? `🧑‍💼 Người giao: ${i.assignerName}` : '',
    i.collaborators?.length ? `👥 Phối hợp: ${i.collaborators.slice(0, 5).join(', ')}${i.collaborators.length > 5 ? ` +${i.collaborators.length - 5}` : ''}` : '',
    i.customer ? `🏢 Khách hàng: ${i.customer}` : '', i.checklist && i.checklist.total > 0 ? `✅ Checklist: ${i.checklist.done}/${i.checklist.total} mục` : '',
    i.description?.trim() ? `📝 ${clip(i.description, 140)}` : '', baseUrl ? `${line}\n🔗 Mở công việc: ${baseUrl}${path}` : '',
  ];
  return rows.filter(Boolean).join('\n').slice(0, 2000);
}
