// Hồ sơ cá nhân & Tùy chọn của chính người dùng (/api/me). Người dùng CHỈ sửa được họ tên, số điện thoại, ảnh đại diện và tùy chọn của mình;
// vai trò, email, phòng ban, chức vụ, trạng thái do Quản trị viên quản lý ở Cài đặt → Người dùng.
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { adminAuth, adminDb } from './firebase-admin';
import { HttpError } from './errors';
import type { Ctx } from './auth';
import { isTerminal } from '../task-core';
import { vnDate } from '../calendar-core';
import { normalizePrefs, parseProfilePatch, type Prefs } from '../profile-core';
import type { StatusGroup } from '../../types/task';

const iso = (v: unknown) => { const t = v as { toMillis?: () => number } | null | undefined; return t?.toMillis ? new Date(t.toMillis()).toISOString() : null; };
export const userPrefs = async (uid: string): Promise<Prefs> => normalizePrefs((await adminDb().doc(`users/${uid}`).get()).data()?.preferences);

/** Số liệu công việc của chính người dùng (tính trong bộ nhớ trên tối đa 500 việc gần nhất của họ). */
async function myStats(c: Ctx, nowMs: number) {
  const snap = await adminDb().collection('tasks').where('organizationId', '==', c.orgId).where('ownerUid', '==', c.uid).limit(500).get();
  const monthStart = Date.parse(`${vnDate(nowMs).slice(0, 7)}-01T00:00:00+07:00`);
  let open = 0, overdue = 0, doneThisMonth = 0;
  for (const s of snap.docs) {
    const d = s.data(); if (d.deletedAt) continue;
    if (isTerminal(d.statusGroup as StatusGroup)) { if (d.statusGroup === 'done' && ((d.completedAt as Timestamp | null)?.toMillis() ?? 0) >= monthStart) doneThisMonth++; continue; }
    open++; const dl = (d.deadlineAt as Timestamp | null)?.toMillis(); if (dl !== undefined && dl < nowMs) overdue++;
  }
  return { open, overdue, doneThisMonth, truncated: snap.size >= 500 };
}

export async function getMe(c: Ctx, nowMs = Date.now()) {
  const u = (await adminDb().doc(`users/${c.uid}`).get()).data();
  if (!u) throw new HttpError(404, 'not-found', 'Không tìm thấy hồ sơ.');
  const [dept, stats] = await Promise.all([u.departmentId ? adminDb().doc(`departments/${u.departmentId}`).get() : Promise.resolve(null), myStats(c, nowMs)]);
  return {
    profile: { uid: c.uid, email: (u.email ?? '') as string, displayName: (u.displayName ?? '') as string, phoneNumber: (u.phoneNumber ?? null) as string | null, avatarUrl: (u.avatarUrl ?? null) as string | null,
      role: u.role as string, position: (u.position ?? null) as string | null, departmentName: (dept?.data()?.name ?? null) as string | null, authProvider: (u.authProvider ?? 'password') as string, lastLoginAt: iso(u.lastLoginAt) },
    preferences: normalizePrefs(u.preferences), stats,
  };
}

export async function updateMe(c: Ctx, raw: unknown) {
  const p = parseProfilePatch(raw); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  const v = p.value, update: Record<string, unknown> = { updatedAt: FieldValue.serverTimestamp() };
  if (v.displayName !== undefined) update.displayName = v.displayName;
  if (v.phoneNumber !== undefined) update.phoneNumber = v.phoneNumber;
  if (v.avatarUrl !== undefined) update.avatarUrl = v.avatarUrl;
  if (v.preferences !== undefined) update.preferences = v.preferences;
  await adminDb().doc(`users/${c.uid}`).update(update);
  if (v.displayName !== undefined) await adminAuth().updateUser(c.uid, { displayName: v.displayName }).catch(() => undefined); // tên hiển thị trong Firebase Auth: không bắt buộc
  const keys = Object.keys(v);
  if (v.displayName !== undefined || v.phoneNumber !== undefined || v.avatarUrl !== undefined)
    await adminDb().collection('userAudit').doc().set({ organizationId: c.orgId, targetUid: c.uid, actorUid: c.uid, actorName: c.name, action: 'self-profile', detail: { fields: keys }, at: FieldValue.serverTimestamp() }).catch(() => undefined);
  return { ok: true };
}
