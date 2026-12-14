// Chấm công bằng GPS + giờ máy chủ (không tin giờ của thiết bị). Mỗi nhân viên một bản ghi / ngày: `attendance/{orgId}_{employeeId}_{YYYY-MM-DD}`.
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from './firebase-admin';
import { HttpError } from './errors';
import type { Ctx } from './auth';
import { loadSettings } from './payroll-settings';
import { distanceM, lateMinutes, parseGeo, parseMonth, vnDate, vnTime, workUnits } from '../attendance-core';
import { hrFinance, hrFull } from '../hr-core';

export const deps = { now: () => Date.now() };
const col = () => adminDb().collection('attendance');
interface Punch { at: number; lat: number; lng: number; accuracy: number | null; distanceM: number | null }
export interface DayDto { id: string; employeeId: string; date: string; checkIn: Punch | null; checkOut: Punch | null; lateMinutes: number; hours: number; units: number; note: string; adjusted: boolean }
const toDto = (id: string, d: FirebaseFirestore.DocumentData): DayDto => ({ id, employeeId: d.employeeId, date: d.date, checkIn: d.checkIn ?? null, checkOut: d.checkOut ?? null, lateMinutes: d.lateMinutes ?? 0, hours: d.hours ?? 0, units: d.units ?? 0, note: d.note ?? '', adjusted: !!d.adjusted });

async function myEmployee(c: Ctx) {
  const s = (await adminDb().collection('employees').where('organizationId', '==', c.orgId).where('uid', '==', c.uid).get()).docs[0];
  if (!s) throw new HttpError(404, 'no-employee', 'Tài khoản của bạn chưa có hồ sơ nhân sự nên chưa chấm công được. Hãy liên hệ Quản trị viên.');
  if (s.data().workStatus === 'resigned') throw new HttpError(403, 'forbidden', 'Hồ sơ đã nghỉ việc, không thể chấm công.');
  return { id: s.id, name: (s.data().fullName ?? c.name) as string };
}
export async function today(c: Ctx) {
  const e = await myEmployee(c), date = vnDate(deps.now()), d = (await col().doc(`${c.orgId}_${e.id}_${date}`).get()).data(), s = await loadSettings(c.orgId);
  return { employeeId: e.id, name: e.name, date, day: d ? toDto(`${c.orgId}_${e.id}_${date}`, d) : null, office: !!s.office, radiusM: s.office?.radiusM ?? null, workStart: s.workStart, workEnd: s.workEnd };
}
export async function punch(c: Ctx, raw: unknown) {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, type = b.type;
  if (type !== 'in' && type !== 'out') throw new HttpError(400, 'invalid', 'Loại chấm công không hợp lệ.');
  const geo = parseGeo(b); if (!geo) throw new HttpError(400, 'no-location', 'Chưa lấy được vị trí. Hãy bật định vị và cho phép trình duyệt truy cập vị trí.');
  const e = await myEmployee(c), s = await loadSettings(c.orgId), now = deps.now(), date = vnDate(now);
  let dist: number | null = null;
  if (s.office) {
    dist = distanceM(geo, s.office);
    if (dist > s.office.radiusM) throw new HttpError(403, 'out-of-range', `Bạn đang cách công ty khoảng ${dist} m, ngoài bán kính cho phép ${s.office.radiusM} m.`);
  }
  const pt: Punch = { at: now, lat: geo.lat, lng: geo.lng, accuracy: geo.accuracy, distanceM: dist }, id = `${c.orgId}_${e.id}_${date}`, ref = col().doc(id);
  await adminDb().runTransaction(async tx => {
    const d = (await tx.get(ref)).data();
    if (type === 'in') {
      if (d?.checkIn) throw new HttpError(409, 'duplicate', `Hôm nay bạn đã vào ca lúc ${vnTime(d.checkIn.at)}.`);
      tx.set(ref, { organizationId: c.orgId, employeeId: e.id, uid: c.uid, date, month: date.slice(0, 7), checkIn: pt, checkOut: null, lateMinutes: lateMinutes(s, now), hours: 0, units: 0, note: '', adjusted: false, createdAt: FieldValue.serverTimestamp() });
    } else {
      if (!d?.checkIn) throw new HttpError(409, 'no-checkin', 'Bạn chưa vào ca hôm nay.');
      if (d.checkOut) throw new HttpError(409, 'duplicate', `Hôm nay bạn đã ra ca lúc ${vnTime(d.checkOut.at)}.`);
      const w = workUnits(s, d.checkIn.at, now);
      tx.update(ref, { checkOut: pt, hours: w.hours, units: d.adjusted ? d.units : w.units, updatedAt: FieldValue.serverTimestamp() });
    }
  });
  return { ok: true, at: vnTime(now), date };
}
/** Bảng công tháng. Toàn quyền/Kế toán: mọi người (hoặc một người); người khác: chỉ của mình. */
export async function month(c: Ctx, q: { month?: string | null; employeeId?: string | null }) {
  const m = parseMonth(q.month) ?? vnDate(deps.now()).slice(0, 7), priv = hrFinance(c.role);
  let eid = q.employeeId || null;
  if (!priv) eid = (await myEmployee(c)).id; else if (!eid) eid = null;
  let qy = col().where('organizationId', '==', c.orgId).where('month', '==', m);
  if (eid) qy = qy.where('employeeId', '==', eid);
  const days = (await qy.get()).docs.map(d => toDto(d.id, d.data())).sort((a, b) => a.date.localeCompare(b.date));
  const sum = new Map<string, { employeeId: string; days: number; units: number; late: number; missing: number }>();
  for (const d of days) { const x = sum.get(d.employeeId) ?? { employeeId: d.employeeId, days: 0, units: 0, late: 0, missing: 0 }; x.days++; x.units += d.units; if (d.lateMinutes > 0) x.late++; if (d.checkIn && !d.checkOut) x.missing++; sum.set(d.employeeId, x); }
  let names: Record<string, string> = {};
  if (priv) names = Object.fromEntries((await adminDb().collection('employees').where('organizationId', '==', c.orgId).get()).docs.map(d => [d.id, `${d.data().code} · ${d.data().fullName}`]));
  return { month: m, days: eid ? days : [], summary: [...sum.values()].map(x => ({ ...x, name: names[x.employeeId] ?? '' })), canAdjust: hrFull(c.role), all: priv };
}
/** Quản lý sửa công một ngày (quên ra ca, đi công tác…). Ghi nhật ký. */
export async function adjust(c: Ctx, id: string, raw: unknown) {
  if (!hrFull(c.role)) throw new HttpError(403, 'forbidden', 'Chỉ Quản trị viên hoặc Giám đốc được sửa công.');
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, units = Number(b.units), note = typeof b.note === 'string' ? b.note.trim().slice(0, 200) : '';
  if (![0, 0.5, 1].includes(units)) throw new HttpError(400, 'invalid', 'Ngày công chỉ nhận 0, 0,5 hoặc 1.');
  if (!note) throw new HttpError(400, 'invalid', 'Vui lòng nhập lý do sửa công.');
  const ref = col().doc(id), d = (await ref.get()).data();
  if (!d || d.organizationId !== c.orgId) throw new HttpError(404, 'not-found', 'Không tìm thấy ngày công.');
  await ref.update({ units, note, adjusted: true, adjustedBy: c.uid, updatedAt: FieldValue.serverTimestamp() });
  await adminDb().collection('hrAudit').doc().set({ organizationId: c.orgId, employeeId: d.employeeId, actorUid: c.uid, actorName: c.name, action: 'attendance-adjust', detail: { date: d.date, from: d.units ?? 0, to: units, note }, at: FieldValue.serverTimestamp() });
  return { ok: true };
}
