// Cấu hình lương & hoa hồng của tổ chức (một tài liệu `payrollSettings/{orgId}`). Xem: nhóm quản lý + kế toán; sửa: Quản trị viên / Giám đốc.
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from './firebase-admin';
import { HttpError } from './errors';
import type { Ctx } from './auth';
import { hrFinance, hrFull } from '../hr-core';
import { DEFAULT_SETTINGS, parseSettings, type PayrollSettings } from '../payroll-core';

const ref = (orgId: string) => adminDb().doc(`payrollSettings/${orgId}`);
export async function loadSettings(orgId: string): Promise<PayrollSettings> {
  const d = (await ref(orgId).get()).data();
  if (!d) return DEFAULT_SETTINGS;
  const p = parseSettings(d.settings); return p.ok ? p.value : DEFAULT_SETTINGS;
}
export async function getSettings(c: Ctx) {
  if (!hrFinance(c.role)) throw new HttpError(403, 'forbidden', 'Bạn không có quyền xem cấu hình lương.');
  return { settings: await loadSettings(c.orgId), canEdit: hrFull(c.role) };
}
export async function saveSettings(c: Ctx, raw: unknown) {
  if (!hrFull(c.role)) throw new HttpError(403, 'forbidden', 'Chỉ Quản trị viên hoặc Giám đốc được sửa cấu hình lương.');
  const p = parseSettings(raw); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  await ref(c.orgId).set({ organizationId: c.orgId, settings: p.value, updatedBy: c.uid, updatedByName: c.name, updatedAt: FieldValue.serverTimestamp() });
  await adminDb().collection('hrAudit').doc().set({ organizationId: c.orgId, employeeId: '*', actorUid: c.uid, actorName: c.name, action: 'payroll-settings', detail: {}, at: FieldValue.serverTimestamp() });
  return { settings: p.value };
}
