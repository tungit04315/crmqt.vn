// Quản lý tài khoản & phòng ban. Chỉ Quản trị viên / Giám đốc. Mọi thay đổi ghi nhật ký `userAudit`. Tài khoản KHÔNG bao giờ bị xóa — chỉ khóa (giữ lịch sử dữ liệu).
import { FieldValue } from 'firebase-admin/firestore';
import { adminAuth, adminDb } from './firebase-admin';
import { EmailJsMailer, type Mailer } from './mailer';
import { HttpError } from './errors';
import type { Ctx } from './auth';
import { rewriteActionLink } from '../auth-action-core';
import { ROLE_LABEL, assignableRoles, canEditTarget, canManageUsers, isManageRole, parseDepartment, parseNewUser, parseUserPatch, type RoleKey } from '../user-core';

interface AuthLike { createUser(p: { email: string; displayName: string; disabled: boolean }): Promise<{ uid: string }>; updateUser(uid: string, p: { disabled?: boolean; displayName?: string }): Promise<unknown>; deleteUser(uid: string): Promise<void>; revokeRefreshTokens(uid: string): Promise<void>; generatePasswordResetLink(email: string): Promise<string> }
export const deps = { auth: (): AuthLike => adminAuth() as unknown as AuthLike, mailer: (): Mailer | null => { try { return EmailJsMailer.fromEnv(); } catch { return null; } } };

const need = (c: Ctx) => { if (!canManageUsers(c.role)) throw new HttpError(403, 'forbidden', 'Chỉ Quản trị viên hoặc Giám đốc mới được quản lý tài khoản.'); };
const iso = (v: unknown) => { const t = v as { toMillis?: () => number } | null | undefined; return t?.toMillis ? new Date(t.toMillis()).toISOString() : null; };
const audit = (orgId: string, c: Ctx, targetUid: string, action: string, detail: Record<string, unknown>) => adminDb().collection('userAudit').doc().set({ organizationId: orgId, targetUid, actorUid: c.uid, actorName: c.name, action, detail, at: FieldValue.serverTimestamp() });
const deptName = async (orgId: string) => new Map((await adminDb().collection('departments').where('organizationId', '==', orgId).get()).docs.map(d => [d.id, (d.data().name ?? d.id) as string]));
async function requireDept(orgId: string, id: string | null) { if (id && (await adminDb().doc(`departments/${id}`).get()).data()?.organizationId !== orgId) throw new HttpError(400, 'invalid', 'Phòng ban không tồn tại.'); }

export async function listUsers(c: Ctx) {
  need(c);
  const [snap, deps_] = await Promise.all([adminDb().collection('users').where('organizationId', '==', c.orgId).get(), deptName(c.orgId)]);
  const users = snap.docs.map(d => { const u = d.data(); return { uid: d.id, email: (u.email ?? '') as string, displayName: (u.displayName ?? u.email ?? d.id) as string, phoneNumber: (u.phoneNumber ?? null) as string | null, role: u.role as string, departmentId: (u.departmentId ?? null) as string | null, departmentName: u.departmentId ? deps_.get(u.departmentId) ?? null : null, position: (u.position ?? null) as string | null, status: (u.status ?? 'inactive') as string, lastLoginAt: iso(u.lastLoginAt), createdAt: iso(u.createdAt), editable: canEditTarget(c.role, u.role) && d.id !== c.uid }; })
    .sort((a, b) => a.displayName.localeCompare(b.displayName, 'vi'));
  return { users, departments: [...deps_].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'vi')), roles: assignableRoles(c.role).map(r => ({ value: r, label: ROLE_LABEL[r] })), me: c.uid };
}

const inviteMail = (name: string, link: string, company: string) => ({ subject: `Tài khoản CRM của bạn đã được tạo`, html: `<div style="font-family:Arial,sans-serif;max-width:520px"><p>Xin chào <b>${esc(name)}</b>,</p><p>Tài khoản CRM của bạn tại <b>${esc(company)}</b> đã được tạo. Vui lòng bấm nút dưới đây để đặt mật khẩu và đăng nhập.</p><p><a href="${esc(link)}" style="background:#2563eb;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Đặt mật khẩu</a></p><p style="font-size:12px;color:#64748b">Nếu bạn không mong đợi email này, hãy bỏ qua.</p></div>` });
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export async function createUser(c: Ctx, raw: unknown, base?: string | null) {
  need(c);
  const p = parseNewUser(raw); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  const v = p.value;
  if (!assignableRoles(c.role).includes(v.role)) throw new HttpError(403, 'forbidden', 'Bạn không có quyền tạo tài khoản với vai trò này.');
  await requireDept(c.orgId, v.departmentId);
  if (!(await adminDb().collection('users').where('email', '==', v.email).limit(1).get()).empty) throw new HttpError(409, 'exists', 'Email này đã có tài khoản.');
  const au = deps.auth();
  let uid: string;
  try { uid = (await au.createUser({ email: v.email, displayName: v.displayName, disabled: false })).uid; }
  catch (e) { if ((e as { code?: string }).code === 'auth/email-already-exists') throw new HttpError(409, 'exists', 'Email này đã có tài khoản.'); throw e; }
  try {
    await adminDb().doc(`users/${uid}`).set({ email: v.email, displayName: v.displayName, phoneNumber: v.phoneNumber, avatarUrl: null, role: v.role, organizationId: c.orgId, branchId: null, departmentId: v.departmentId, position: v.position, status: 'active', authProvider: 'password', lastLoginAt: null, createdBy: c.uid, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
    await audit(c.orgId, c, uid, 'create', { email: v.email, role: v.role, departmentId: v.departmentId });
  } catch (e) { await au.deleteUser(uid).catch(() => undefined); throw e; } // không để lại tài khoản đăng nhập mà không có hồ sơ
  const link = await au.generatePasswordResetLink(v.email).then(l => rewriteActionLink(l, base)).catch(() => null);
  let emailed = false;
  const mailer = link ? deps.mailer() : null;
  if (link && mailer) { try { const company = ((await adminDb().doc(`companyProfile/${c.orgId}`).get()).data()?.name as string) || 'công ty'; const m = inviteMail(v.displayName, link, company); await mailer.send({ to: v.email, toName: v.displayName, ...m }); emailed = true; } catch { /* admin vẫn có liên kết để gửi tay */ } }
  return { uid, setupLink: link, emailed };
}

export async function updateUser(c: Ctx, uid: string, raw: unknown) {
  need(c);
  const p = parseUserPatch(raw); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  const patch = p.value, ref = adminDb().doc(`users/${uid}`);
  const cur = (await ref.get()).data();
  if (!cur || cur.organizationId !== c.orgId) throw new HttpError(404, 'not-found', 'Không tìm thấy tài khoản.');
  if (!canEditTarget(c.role, cur.role)) throw new HttpError(403, 'forbidden', 'Bạn không có quyền sửa tài khoản này.');
  if (uid === c.uid && (patch.role !== undefined && patch.role !== cur.role || patch.status !== undefined && patch.status !== cur.status)) throw new HttpError(403, 'forbidden', 'Không thể tự đổi vai trò hoặc khóa chính mình.');
  if (patch.role && patch.role !== cur.role && !assignableRoles(c.role).includes(patch.role)) throw new HttpError(403, 'forbidden', 'Bạn không có quyền gán vai trò này.');
  const next = { role: (patch.role ?? cur.role) as RoleKey, departmentId: patch.departmentId !== undefined ? patch.departmentId : (cur.departmentId ?? null), status: patch.status ?? cur.status };
  if (['manager', 'sales'].includes(next.role) && !next.departmentId) throw new HttpError(400, 'invalid', `Vai trò "${ROLE_LABEL[next.role]}" cần chọn phòng ban.`);
  await requireDept(c.orgId, next.departmentId);
  const au = deps.auth(), disabling = patch.status !== undefined && patch.status !== 'active' && cur.status === 'active', enabling = patch.status === 'active' && cur.status !== 'active';
  if (disabling || enabling) await au.updateUser(uid, { disabled: !enabling });
  if (patch.displayName) await au.updateUser(uid, { displayName: patch.displayName }).catch(() => undefined);
  await ref.update({ ...patch, updatedAt: FieldValue.serverTimestamp(), updatedBy: c.uid });
  // Đổi vai trò/phòng ban/khóa → buộc đăng nhập lại để phiên cũ không giữ quyền cũ
  if (disabling || patch.role !== undefined && patch.role !== cur.role || patch.departmentId !== undefined && patch.departmentId !== (cur.departmentId ?? null)) await au.revokeRefreshTokens(uid).catch(() => undefined);
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  for (const [k, v] of Object.entries(patch)) if ((cur[k] ?? null) !== v) changes[k] = { from: cur[k] ?? null, to: v };
  await audit(c.orgId, c, uid, 'update', changes);
  return { ok: true };
}

export async function resetLink(c: Ctx, uid: string, base?: string | null) {
  need(c);
  const u = (await adminDb().doc(`users/${uid}`).get()).data();
  if (!u || u.organizationId !== c.orgId) throw new HttpError(404, 'not-found', 'Không tìm thấy tài khoản.');
  if (!canEditTarget(c.role, u.role)) throw new HttpError(403, 'forbidden', 'Bạn không có quyền với tài khoản này.');
  const link = rewriteActionLink(await deps.auth().generatePasswordResetLink(u.email), base);
  await audit(c.orgId, c, uid, 'reset-password', {});
  return { setupLink: link };
}

// ---------------- Phòng ban ----------------
export async function listDepartments(c: Ctx) {
  const [deps_, users] = await Promise.all([adminDb().collection('departments').where('organizationId', '==', c.orgId).get(), adminDb().collection('users').where('organizationId', '==', c.orgId).get()]);
  const count = new Map<string, number>(); for (const u of users.docs) { const d = u.data().departmentId; if (d) count.set(d, (count.get(d) ?? 0) + 1); }
  return { departments: deps_.docs.map(d => ({ id: d.id, name: (d.data().name ?? d.id) as string, members: count.get(d.id) ?? 0 })).sort((a, b) => a.name.localeCompare(b.name, 'vi')), can: { edit: canManageUsers(c.role) } };
}
const sameName = async (orgId: string, name: string, exceptId?: string) => (await adminDb().collection('departments').where('organizationId', '==', orgId).get()).docs.some(d => d.id !== exceptId && String(d.data().name).toLowerCase() === name.toLowerCase());
export async function createDepartment(c: Ctx, raw: unknown) {
  need(c); const p = parseDepartment(raw); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  if (await sameName(c.orgId, p.value.name)) throw new HttpError(409, 'exists', 'Đã có phòng ban trùng tên.');
  const ref = adminDb().collection('departments').doc();
  await ref.set({ organizationId: c.orgId, name: p.value.name, createdBy: c.uid, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
  return { id: ref.id };
}
export async function renameDepartment(c: Ctx, id: string, raw: unknown) {
  need(c); const p = parseDepartment(raw); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  const ref = adminDb().doc(`departments/${id}`), d = (await ref.get()).data();
  if (!d || d.organizationId !== c.orgId) throw new HttpError(404, 'not-found', 'Không tìm thấy phòng ban.');
  if (await sameName(c.orgId, p.value.name, id)) throw new HttpError(409, 'exists', 'Đã có phòng ban trùng tên.');
  await ref.update({ name: p.value.name, updatedAt: FieldValue.serverTimestamp() });
  return { ok: true };
}
export async function deleteDepartment(c: Ctx, id: string) {
  need(c);
  const ref = adminDb().doc(`departments/${id}`), d = (await ref.get()).data();
  if (!d || d.organizationId !== c.orgId) throw new HttpError(404, 'not-found', 'Không tìm thấy phòng ban.');
  if (!(await adminDb().collection('users').where('organizationId', '==', c.orgId).where('departmentId', '==', id).limit(1).get()).empty) throw new HttpError(409, 'in-use', 'Phòng ban còn nhân viên — hãy chuyển họ sang phòng ban khác trước.');
  await ref.delete();
  return { ok: true };
}
