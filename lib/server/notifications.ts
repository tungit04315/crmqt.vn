// Thông báo trong ứng dụng (chuông + trang Thông báo). Collection `notifications` (chỉ máy chủ đọc/ghi), mỗi tài liệu thuộc đúng MỘT người nhận.
// Không có tiến trình nền, nên thông báo được ĐỒNG BỘ THEO YÊU CẦU: khi người dùng mở ứng dụng/chuông, máy chủ tính các thông báo hiện hành
// từ dữ liệu thật (luật ở lib/calendar-core.ts) và ghi bổ sung. Đồng bộ tối đa 1 lần / 5 phút / người (ép làm mới tối thiểu 30 giây).
//  • Mã thông báo là tất định (uid + khoá nghiệp vụ) ⇒ không trùng lặp và trạng thái Đã đọc/Đã ẩn được giữ nguyên qua các lần đồng bộ.
//  • Điều kiện không còn đúng (đã hoàn thành việc, đã thu tiền, đổi hạn…) ⇒ thông báo được đánh dấu `resolved` và biến mất khỏi danh sách.
import { createHash } from 'node:crypto';
import { Timestamp } from 'firebase-admin/firestore';
import { adminDb } from './firebase-admin';
import { HttpError } from './errors';
import type { Ctx } from './auth';
import { notificationSources } from './calendar';
import { userPrefs } from './me';
import { NOTIF_THROTTLE_MS, buildNotifications, type NotifCandidate, type NotifLevel } from '../calendar-core';

const col = () => adminDb().collection('notifications');
const MAX_LIST = 200, MAX_AGE_MS = 60 * 86400_000, FORCE_MIN_MS = 30_000;
export const deps = { sources: notificationSources };
const idOf = (uid: string, key: string) => `${uid}_${createHash('sha1').update(key).digest('hex').slice(0, 20)}`;
const ms = (v: unknown) => (v as { toMillis?: () => number } | null | undefined)?.toMillis?.() ?? null;
export interface NotificationDto { id: string; kind: string; level: NotifLevel; title: string; body: string; href: string | null; at: string; read: boolean }

interface NDoc { organizationId: string; uid: string; key: string; kind: string; level: NotifLevel; title: string; body: string; href: string | null; at: string; createdAt: Timestamp; readAt: Timestamp | null; dismissedAt: Timestamp | null; resolved: boolean }

/** Ghi các thông báo hiện hành và đóng những thông báo không còn đúng. Trả về số thông báo mới. */
export async function applyCandidates(orgId: string, uid: string, cands: NotifCandidate[], nowMs: number): Promise<{ created: number; resolved: number }> {
  const existing = await col().where('uid', '==', uid).where('organizationId', '==', orgId).limit(1000).get();
  const byId = new Map<string, NDoc>(existing.docs.map(d => [d.id, d.data() as NDoc] as [string, NDoc])), live = new Set<string>();
  let created = 0, resolved = 0;
  for (const cnd of cands) {
    const id = idOf(uid, cnd.key); live.add(id); const cur = byId.get(id);
    if (!cur) { await col().doc(id).set({ organizationId: orgId, uid, key: cnd.key, kind: cnd.kind, level: cnd.level, title: cnd.title, body: cnd.body, href: cnd.href, at: cnd.at, createdAt: Timestamp.fromMillis(nowMs), readAt: null, dismissedAt: null, resolved: false } satisfies NDoc); created++; }
    else if (cur.resolved) { await col().doc(id).update({ resolved: false, readAt: null, body: cnd.body, level: cnd.level, at: cnd.at }); created++; } // điều kiện quay lại ⇒ báo lại
    else if (cur.body !== cnd.body || cur.level !== cnd.level) await col().doc(id).update({ body: cnd.body, level: cnd.level }); // cập nhật nội dung (vd số ngày quá hạn) nhưng giữ trạng thái đã đọc
  }
  for (const [id, cur] of byId) if (!live.has(id) && !cur.resolved) { await col().doc(id).update({ resolved: true }); resolved++; }
  return { created, resolved };
}

async function maybeSync(c: Ctx, force: boolean, nowMs: number) {
  const ref = adminDb().doc(`notificationState/${c.uid}`), last = ms((await ref.get()).data()?.lastSyncAt);
  if (last !== null && nowMs - last < (force ? FORCE_MIN_MS : NOTIF_THROTTLE_MS)) return false;
  await ref.set({ organizationId: c.orgId, lastSyncAt: Timestamp.fromMillis(nowMs) }); // ghi trước để hai tab mở cùng lúc không cùng đồng bộ
  try { await applyCandidates(c.orgId, c.uid, buildNotifications(await deps.sources(c, nowMs)), nowMs); }
  catch (e) { await ref.set({ organizationId: c.orgId, lastSyncAt: Timestamp.fromMillis(0) }); throw e; } // lỗi ⇒ lần sau thử lại ngay
  return true;
}
export async function listNotifications(c: Ctx, sp: URLSearchParams, nowMs = Date.now()) {
  let syncError = false;
  try { await maybeSync(c, sp.get('refresh') === '1', nowMs); } catch (e) { console.error('[notifications:sync]', e); syncError = true; }
  const [snap, prefs] = await Promise.all([col().where('uid', '==', c.uid).where('organizationId', '==', c.orgId).limit(1000).get(), userPrefs(c.uid).catch(() => null)]);
  const off = new Set<string>(prefs?.notifyOff ?? []); // loại thông báo người dùng đã tắt ở Tùy chọn của tôi
  const all = snap.docs.map(d => ({ id: d.id, d: d.data() as NDoc })).filter(({ d }) => !d.resolved && !d.dismissedAt && !off.has(d.kind) && nowMs - (ms(d.createdAt) ?? nowMs) <= MAX_AGE_MS)
    .sort((a, b) => (ms(b.d.createdAt) ?? 0) - (ms(a.d.createdAt) ?? 0) || b.d.at.localeCompare(a.d.at));
  const limit = Math.min(MAX_LIST, Math.max(1, Number(sp.get('limit')) || 50));
  const items: NotificationDto[] = all.slice(0, limit).map(({ id, d }) => ({ id, kind: d.kind, level: d.level, title: d.title, body: d.body, href: d.href, at: d.at, read: !!d.readAt }));
  return { items, unread: all.filter(x => !x.d.readAt).length, total: all.length, syncError };
}
const body = (raw: unknown) => (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
/** action: read (ids | all) · unread (ids) · dismiss (ids | all). Chỉ tác động lên thông báo của chính người gọi. */
export async function actNotifications(c: Ctx, raw: unknown, nowMs = Date.now()) {
  const b = body(raw), action = b.action; if (action !== 'read' && action !== 'unread' && action !== 'dismiss') throw new HttpError(400, 'invalid', 'Thao tác không hợp lệ.');
  const ids = Array.isArray(b.ids) ? (b.ids as unknown[]).filter((x): x is string => typeof x === 'string').slice(0, 200) : [];
  if (b.all !== true && !ids.length) throw new HttpError(400, 'invalid', 'Chưa chọn thông báo.');
  if (b.all === true && action === 'unread') throw new HttpError(400, 'invalid', 'Thao tác không hợp lệ.');
  const snap = await col().where('uid', '==', c.uid).where('organizationId', '==', c.orgId).limit(1000).get();
  const pick = snap.docs.filter(d => { const n = d.data() as NDoc; return !n.resolved && !n.dismissedAt && (b.all === true || ids.includes(d.id)); });
  const t = Timestamp.fromMillis(nowMs); let changed = 0;
  for (const d of pick) {
    const n = d.data() as NDoc;
    if (action === 'read' && !n.readAt) { await d.ref.update({ readAt: t }); changed++; }
    else if (action === 'unread' && n.readAt) { await d.ref.update({ readAt: null }); changed++; }
    else if (action === 'dismiss') { await d.ref.update({ dismissedAt: t, readAt: n.readAt ?? t }); changed++; }
  }
  return { changed };
}
