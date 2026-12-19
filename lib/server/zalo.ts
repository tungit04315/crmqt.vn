// Tích hợp Zalo Bot: liên kết tài khoản nhân viên (bằng mã nhắn cho bot) và gửi nhắc việc.
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { adminDb } from './firebase-admin';
import type { Ctx } from './auth';
import { HttpError } from './errors';
import { LINK_TTL_MS, codeFromText, newLinkCode, parseIncoming, reminderText, webhookSecret } from '../zalo-core';
import { OVERDUE_GRACE_MS, dueReminder, formatDateTime, groupOf, isTerminal } from '../task-core';
import { PRIORITY_LABEL, type TaskPriority } from '@/types/task';
import { getTaskConfig } from './tasks';
import { timingSafeEqual } from 'node:crypto';

const token = () => (process.env.ZALO_BOT_TOKEN ?? '').trim();
const baseUrl = () => (process.env.APP_BASE_URL ?? '').trim().replace(/\/+$/, '');
export const zaloConfigured = () => token().length > 10;
const api = (fn: string) => `https://bot-api.zaloplatforms.com/bot${token()}/${fn}`;

export async function zaloSend(chatId: string, text: string): Promise<boolean> {
  if (!zaloConfigured()) return false;
  try {
    const r = await fetch(api('sendMessage'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chatId, text: text.slice(0, 2000) }), signal: AbortSignal.timeout(8000) });
    const j = (await r.json().catch(() => ({}))) as { ok?: boolean };
    return r.ok && j.ok !== false;
  } catch (e) { console.error('[zalo] send', e instanceof Error ? e.message : e); return false; }
}

export async function zaloStatus(c: Ctx): Promise<{ configured: boolean; linked: boolean; canSetup: boolean }> {
  const u = (await adminDb().doc(`users/${c.uid}`).get()).data();
  return { configured: zaloConfigured(), linked: typeof u?.zaloChatId === 'string' && !!u.zaloChatId, canSetup: c.role === 'super_admin' || c.role === 'director' };
}
export async function createZaloLink(c: Ctx, nowMs = Date.now()): Promise<{ code: string; expiresAt: string }> {
  if (!zaloConfigured()) throw new HttpError(503, 'not-configured', 'Hệ thống chưa cấu hình Zalo Bot.');
  const db = adminDb();
  for (let i = 0; i < 5; i++) {
    const code = newLinkCode(), ref = db.doc(`zaloLinks/${code}`);
    const ex = (await ref.get()).data();
    if (ex && (ex.expiresAt as Timestamp).toMillis() > nowMs) continue;
    await ref.set({ uid: c.uid, orgId: c.orgId, expiresAt: Timestamp.fromMillis(nowMs + LINK_TTL_MS) });
    return { code, expiresAt: new Date(nowMs + LINK_TTL_MS).toISOString() };
  }
  throw new HttpError(500, 'internal', 'Không tạo được mã liên kết, vui lòng thử lại.');
}
export async function unlinkZalo(c: Ctx): Promise<{ ok: true }> {
  await adminDb().doc(`users/${c.uid}`).update({ zaloChatId: FieldValue.delete() });
  return { ok: true };
}

export function verifyWebhook(req: Request): void {
  const got = req.headers.get('x-bot-api-secret-token') ?? '', want = zaloConfigured() ? webhookSecret(token()) : '';
  const a = Buffer.from(got), b = Buffer.from(want);
  if (!want || a.length !== b.length || !timingSafeEqual(a, b)) throw new HttpError(401, 'unauthorized', 'Sai khóa webhook.');
}
const HELP = 'Xin chào! Để nhận nhắc việc qua Zalo, hãy vào CRM → Hồ sơ cá nhân → “Liên kết Zalo”, lấy mã 6 ký tự rồi nhắn mã đó cho mình.';
export async function handleWebhook(raw: unknown, nowMs = Date.now()): Promise<{ ok: true }> {
  const m = parseIncoming(raw); if (!m) return { ok: true };
  const code = codeFromText(m.text);
  if (!code) { await zaloSend(m.chatId, HELP); return { ok: true }; }
  const db = adminDb(), ref = db.doc(`zaloLinks/${code}`), s = await ref.get(), d = s.data();
  if (!d || (d.expiresAt as Timestamp).toMillis() < nowMs) { await zaloSend(m.chatId, 'Mã không đúng hoặc đã hết hạn (15 phút). Hãy tạo mã mới trong CRM.'); return { ok: true }; }
  await db.doc(`users/${d.uid as string}`).update({ zaloChatId: m.chatId });
  await ref.delete();
  await zaloSend(m.chatId, '✅ Đã liên kết Zalo với tài khoản CRM. Từ giờ bạn sẽ nhận nhắc việc ở đây với những công việc chọn “Nhắc qua Zalo”.');
  return { ok: true };
}
/** Quản trị gọi một lần (hoặc khi đổi token) để Zalo gửi tin nhắn đến /api/zalo/webhook */
export async function setupZaloWebhook(): Promise<{ url: string; result: unknown }> {
  if (!zaloConfigured()) throw new HttpError(503, 'not-configured', 'Chưa có biến môi trường ZALO_BOT_TOKEN.');
  if (!baseUrl()) throw new HttpError(503, 'not-configured', 'Chưa có biến môi trường APP_BASE_URL.');
  const url = `${baseUrl()}/api/zalo/webhook`;
  const r = await fetch(api('setWebhook'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url, secret_token: webhookSecret(token()) }), signal: AbortSignal.timeout(10000) });
  return { url, result: await r.json().catch(() => ({})) };
}

/** Gửi nhắc deadline qua Zalo cho các việc chọn “Nhắc qua Zalo”. Ghi nhận mốc TRƯỚC khi gửi (mỗi mốc tối đa một lần, không dồn tin). */
export async function sendZaloReminders(orgId: string, nowMs = Date.now()): Promise<{ sent: number }> {
  if (!zaloConfigured()) return { sent: 0 };
  const cfg = await getTaskConfig(orgId), db = adminDb(), maxAhead = Math.max(0, ...cfg.reminderMinutes) * 60_000;
  const snap = await db.collection('tasks').where('organizationId', '==', orgId).where('deadlineAt', '>=', Timestamp.fromMillis(nowMs - OVERDUE_GRACE_MS)).where('deadlineAt', '<=', Timestamp.fromMillis(nowMs + maxAhead))
    .orderBy('deadlineAt', 'asc').limit(500).get();
  let sent = 0;
  for (const s of snap.docs) {
    const d = s.data(), dl = d.deadlineAt ? (d.deadlineAt as Timestamp).toMillis() : null, g = d.statusGroup ?? groupOf(cfg, d.status);
    if (d.deletedAt || isTerminal(g) || dl === null || !d.remind?.on || !d.remind?.zalo) continue;
    const r = dueReminder(dl, nowMs, cfg.reminderMinutes, d.zaloLog ?? {});
    if (!r.send) continue;
    const claimed = await db.runTransaction(async tx => {
      const cur = (await tx.get(s.ref)).data(); if (!cur || (cur.zaloLog ?? {})[r.send as string]) return false;
      const log: Record<string, Timestamp> = { ...(cur.zaloLog ?? {}) }; for (const k of new Set([r.send as string, ...r.mark])) log[k] = Timestamp.fromMillis(nowMs);
      tx.update(s.ref, { zaloLog: log }); return true;
    });
    if (!claimed) continue;
    const overdue = r.send === 'overdue', uids = [...new Set([d.ownerUid, ...(d.collaboratorUids ?? []), ...(overdue ? [d.assignerUid] : [])])] as string[];
    const text = reminderText({
      kind: overdue ? 'overdue' : 'before', code: d.code, title: d.title, deadlineText: formatDateTime(dl), minutesLeft: overdue ? Math.round((nowMs - dl) / 60_000) : Math.round((dl - nowMs) / 60_000), ownerName: d.ownerName,
      priority: PRIORITY_LABEL[d.priority as TaskPriority] ?? '', type: d.type ?? '', status: cfg.statuses.find(x => x.key === d.status)?.label ?? d.status ?? '', progress: typeof d.progress === 'number' ? d.progress : null,
      startText: d.startAt ? formatDateTime((d.startAt as Timestamp).toMillis()) : '', assignerName: d.assignerName && d.assignerName !== d.ownerName ? d.assignerName : '',
      collaborators: ((d.collaborators ?? []) as { name?: string }[]).map(x => String(x.name ?? '')).filter(Boolean), customer: d.customerName ? `${d.customerCode ? `${d.customerCode} – ` : ''}${d.customerName}` : '',
      checklist: Array.isArray(d.checklist) ? { done: (d.checklist as { done: boolean }[]).filter(x => x.done).length, total: d.checklist.length } : null, description: d.description ?? '',
    }, baseUrl(), `/tasks/${s.id}`);
    for (const u of await db.getAll(...uids.map(x => db.doc(`users/${x}`)))) {
      const ud = u.data(); if (ud && ud.organizationId === orgId && ud.status === 'active' && typeof ud.zaloChatId === 'string' && ud.zaloChatId && await zaloSend(ud.zaloChatId, text)) sent++;
    }
  }
  return { sent };
}
