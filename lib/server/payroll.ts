// Bảng lương theo kỳ (tháng): Đã tính → Chờ duyệt → Đã duyệt (khóa) → Đã chi. Kế toán tính & trình, Giám đốc / Quản trị viên duyệt.
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from './firebase-admin';
import { HttpError } from './errors';
import type { Ctx } from './auth';
import { loadSettings } from './payroll-settings';
import { hrFinance, hrFull } from '../hr-core';
import { standardDaysOf } from '../payroll-core';
import { computeLine, parseAdjustments, parseMonthKey, parseProfile, periodEditable, type Adjustment, type LineCalc, type SalaryProfile } from '../payroll-calc';
import { vnDate } from '../attendance-core';
import { commissionsFor } from './commission';

export const deps = { now: () => Date.now() };
const db = () => adminDb(), pid = (o: string, m: string) => `${o}_${m}`, lid = (o: string, m: string, e: string) => `${o}_${m}_${e}`;
const needFin = (c: Ctx) => { if (!hrFinance(c.role)) throw new HttpError(403, 'forbidden', 'Bạn không có quyền với bảng lương.'); };
const audit = (c: Ctx, employeeId: string, action: string, detail: Record<string, unknown>) => db().collection('hrAudit').doc().set({ organizationId: c.orgId, employeeId, actorUid: c.uid, actorName: c.name, action, detail, at: FieldValue.serverTimestamp() });
export interface LineDto extends LineCalc {
  commissionDetail: import('../commission-core').CommissionResult | null; id: string; employeeId: string; code: string; name: string; noProfile: boolean; workedOverride: number | null; note: string }
export interface PeriodDto { id: string; month: string; status: string; payDate: string; count: number; gross: number; deduction: number; net: number; history: { at: number; by: string; action: string }[] }

export async function getProfile(c: Ctx, employeeId: string) {
  needFin(c); const e = (await db().doc(`employees/${employeeId}`).get()).data();
  if (!e || e.organizationId !== c.orgId) throw new HttpError(404, 'not-found', 'Không tìm thấy hồ sơ.');
  const d = (await db().doc(`salaryProfiles/${employeeId}`).get()).data();
  return { employee: { id: employeeId, code: e.code, fullName: e.fullName, kind: e.kind }, profile: (d?.profile ?? { payBasis: e.kind === 'collaborator' ? 'fixed' : 'attendance', rates: [], items: [] }) as SalaryProfile, canEdit: hrFull(c.role) };
}
export async function saveProfile(c: Ctx, employeeId: string, raw: unknown) {
  if (!hrFull(c.role)) throw new HttpError(403, 'forbidden', 'Chỉ Quản trị viên hoặc Giám đốc được sửa lương cứng.');
  const e = (await db().doc(`employees/${employeeId}`).get()).data();
  if (!e || e.organizationId !== c.orgId) throw new HttpError(404, 'not-found', 'Không tìm thấy hồ sơ.');
  const p = parseProfile(raw); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  await db().doc(`salaryProfiles/${employeeId}`).set({ organizationId: c.orgId, employeeId, profile: p.value, updatedBy: c.uid, updatedAt: FieldValue.serverTimestamp() });
  await audit(c, employeeId, 'salary-profile', { rates: p.value.rates.length, items: p.value.items.length });
  return { ok: true };
}
const mapPeriod = (id: string, d: FirebaseFirestore.DocumentData): PeriodDto => ({ id, month: d.month, status: d.status, payDate: d.payDate, count: d.count ?? 0, gross: d.gross ?? 0, deduction: d.deduction ?? 0, net: d.net ?? 0, history: d.history ?? [] });
export async function listPeriods(c: Ctx) {
  needFin(c);
  const s = await db().collection('payrollPeriods').where('organizationId', '==', c.orgId).get();
  return { items: s.docs.map(d => mapPeriod(d.id, d.data())).sort((a, b) => b.month.localeCompare(a.month)), canApprove: hrFull(c.role) };
}
const mapLine = (id: string, d: FirebaseFirestore.DocumentData): LineDto => ({ id, employeeId: d.employeeId, code: d.code ?? '', name: d.name ?? '', commissionDetail: d.commissionDetail ?? null, noProfile: !!d.noProfile, workedOverride: d.workedOverride ?? null, note: d.note ?? '', base: d.base, standardDays: d.standardDays, workedDays: d.workedDays, baseSalary: d.baseSalary, allowances: d.allowances ?? [], deductionsRecurring: d.deductionsRecurring ?? [],
  adjustments: d.adjustments ?? [], commission: d.commission ?? 0, allowanceTotal: d.allowanceTotal, bonusTotal: d.bonusTotal, deductionTotal: d.deductionTotal, gross: d.gross, net: d.net });
export async function getPeriod(c: Ctx, month: string) {
  needFin(c); const m = parseMonthKey(month); if (!m) throw new HttpError(400, 'invalid', 'Kỳ lương không hợp lệ.');
  const p = (await db().doc(`payrollPeriods/${pid(c.orgId, m)}`).get()).data();
  if (!p) return { period: null, lines: [], canApprove: hrFull(c.role) };
  const ls = await db().collection('payrollLines').where('organizationId', '==', c.orgId).where('month', '==', m).get();
  return { period: mapPeriod(pid(c.orgId, m), p), lines: ls.docs.map(d => mapLine(d.id, d.data())).sort((a, b) => a.code.localeCompare(b.code)), canApprove: hrFull(c.role) };
}
const totals = (lines: LineCalc[]) => ({ count: lines.length, gross: lines.reduce((s, l) => s + l.gross, 0), deduction: lines.reduce((s, l) => s + l.deductionTotal, 0), net: lines.reduce((s, l) => s + l.net, 0) });
const push = (c: Ctx, h: unknown, action: string) => [...((h as unknown[]) ?? []), { at: deps.now(), by: c.name, action }].slice(-50);

/** Tạo kỳ lương mới hoặc tính lại (chỉ khi còn ở trạng thái "Đã tính"). Giữ nguyên thưởng / khấu trừ đã nhập tay. */
export async function calculate(c: Ctx, month: unknown) {
  needFin(c); const m = parseMonthKey(month); if (!m) throw new HttpError(400, 'invalid', 'Kỳ lương không hợp lệ (năm-tháng).');
  if (m > vnDate(deps.now()).slice(0, 7)) throw new HttpError(400, 'invalid', 'Chưa thể tính lương cho tháng chưa tới.');
  const pref = db().doc(`payrollPeriods/${pid(c.orgId, m)}`), old = (await pref.get()).data();
  if (old && !periodEditable(old.status)) throw new HttpError(409, 'locked', 'Kỳ lương đã trình duyệt hoặc đã duyệt nên không tính lại được. Nếu cần sửa, Giám đốc hãy trả kỳ về trạng thái đã tính.');
  const s = await loadSettings(c.orgId), std = standardDaysOf(s, m), end = `${m}-31`;
  const [emps, profs, att, oldLines] = await Promise.all([db().collection('employees').where('organizationId', '==', c.orgId).get(), db().collection('salaryProfiles').where('organizationId', '==', c.orgId).get(),
    db().collection('attendance').where('organizationId', '==', c.orgId).where('month', '==', m).get(), db().collection('payrollLines').where('organizationId', '==', c.orgId).where('month', '==', m).get()]);
  const prof = new Map<string, SalaryProfile>(profs.docs.map(d => [d.id, d.data().profile as SalaryProfile] as [string, SalaryProfile])), worked = new Map<string, number>(), prev = new Map<string, FirebaseFirestore.DocumentData>(oldLines.docs.map(d => [d.data().employeeId as string, d.data()] as [string, FirebaseFirestore.DocumentData]));
  for (const a of att.docs) worked.set(a.data().employeeId, (worked.get(a.data().employeeId) ?? 0) + (a.data().units ?? 0));
  const cm = await commissionsFor(c.orgId, m, s, emps.docs), eligible = emps.docs.filter(e => { const x = e.data(); return (!x.startDate || x.startDate <= end) && (x.workStatus !== 'resigned' || (x.endDate && x.endDate.slice(0, 7) >= m)); });
  const calcs: LineCalc[] = [];
  await Promise.all(eligible.map(async e => {
    const x = e.data(), pv = prev.get(e.id), adj = (pv?.adjustments ?? []) as Adjustment[], ov = (pv?.workedOverride ?? null) as number | null, profile = prof.get(e.id) ?? null;
    const calc = computeLine({ profile, month: m, standardDays: std, workedDays: ov ?? worked.get(e.id) ?? 0, adjustments: adj, commission: cm.get(e.id)?.commission ?? 0 }); calcs.push(calc);
    await db().doc(`payrollLines/${lid(c.orgId, m, e.id)}`).set({ organizationId: c.orgId, month: m, employeeId: e.id, code: x.code ?? '', name: x.fullName ?? '', noProfile: !profile || !profile.rates.length, workedOverride: ov, note: pv?.note ?? '', commissionDetail: cm.get(e.id) ?? null, ...calc });
  }));
  for (const [eid] of prev) if (!eligible.some(e => e.id === eid)) await db().doc(`payrollLines/${lid(c.orgId, m, eid)}`).delete();
  const [yy, mm] = m.split('-').map(Number), last = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate(), payDate = new Date(Date.UTC(yy, mm, Math.min(s.payday, last))).toISOString().slice(0, 10);
  await pref.set({ organizationId: c.orgId, month: m, status: 'calculated', payDate, ...totals(calcs), history: push(c, old?.history, old ? 'Tính lại' : 'Tạo kỳ lương'), createdAt: old?.createdAt ?? FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
  return { month: m, count: calcs.length };
}
/** Sửa dòng lương: thưởng / khấu trừ nhập tay, ghi chú, ngày công thủ công (dùng cho cộng tác viên hoặc bù công). */
export async function updateLine(c: Ctx, id: string, raw: unknown) {
  needFin(c); const lref = db().doc(`payrollLines/${id}`), l = (await lref.get()).data();
  if (!l || l.organizationId !== c.orgId) throw new HttpError(404, 'not-found', 'Không tìm thấy dòng lương.');
  const p = (await db().doc(`payrollPeriods/${pid(c.orgId, l.month)}`).get()).data();
  if (!p || !periodEditable(p.status)) throw new HttpError(409, 'locked', 'Kỳ lương đã khóa, không sửa được.');
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, adj = parseAdjustments(b.adjustments ?? l.adjustments ?? []); if (!adj.ok) throw new HttpError(400, 'invalid', adj.error);
  let ov: number | null = l.workedOverride ?? null;
  if ('workedOverride' in b) { if (b.workedOverride === null || b.workedOverride === '') ov = null; else { const n = Number(b.workedOverride); if (!(n >= 0 && n <= 31)) throw new HttpError(400, 'invalid', 'Ngày công phải từ 0 đến 31.'); ov = n; } }
  const note = typeof b.note === 'string' ? b.note.trim().slice(0, 200) : (l.note ?? ''), sp = (await db().doc(`salaryProfiles/${l.employeeId}`).get()).data();
  const calc = computeLine({ profile: (sp?.profile ?? null) as SalaryProfile | null, month: l.month, standardDays: l.standardDays, workedDays: ov ?? await attendedDays(c.orgId, l.month, l.employeeId), adjustments: adj.value, commission: l.commission ?? 0 });
  await lref.update({ ...calc, adjustments: adj.value, workedOverride: ov, note });
  const all = await db().collection('payrollLines').where('organizationId', '==', c.orgId).where('month', '==', l.month).get();
  await db().doc(`payrollPeriods/${pid(c.orgId, l.month)}`).update({ ...totals(all.docs.map(d => d.data() as LineCalc)), updatedAt: FieldValue.serverTimestamp() });
  await audit(c, l.employeeId, 'payroll-line', { month: l.month, adjustments: adj.value.length, workedOverride: ov });
  return { ok: true };
}
async function attendedDays(orgId: string, m: string, employeeId: string) { return (await db().collection('attendance').where('organizationId', '==', orgId).where('month', '==', m).where('employeeId', '==', employeeId).get()).docs.reduce((s, d) => s + (d.data().units ?? 0), 0); }
const FLOW: Record<string, { from: string[]; to: string; need: 'fin' | 'full'; label: string }> = {
  submit: { from: ['calculated'], to: 'pending_approval', need: 'fin', label: 'Trình duyệt' },
  approve: { from: ['pending_approval'], to: 'approved', need: 'full', label: 'Duyệt (khóa kỳ lương)' },
  reject: { from: ['pending_approval', 'approved'], to: 'calculated', need: 'full', label: 'Trả về chỉnh sửa' },
  pay: { from: ['approved'], to: 'paid', need: 'fin', label: 'Xác nhận đã chi lương' },
};
export async function transition(c: Ctx, month: string, action: unknown) {
  const f = typeof action === 'string' ? FLOW[action] : undefined; if (!f) throw new HttpError(400, 'invalid', 'Thao tác không hợp lệ.');
  if (f.need === 'full' ? !hrFull(c.role) : !hrFinance(c.role)) throw new HttpError(403, 'forbidden', f.need === 'full' ? 'Chỉ Giám đốc hoặc Quản trị viên được duyệt.' : 'Bạn không có quyền.');
  const m = parseMonthKey(month); if (!m) throw new HttpError(400, 'invalid', 'Kỳ lương không hợp lệ.');
  const ref = db().doc(`payrollPeriods/${pid(c.orgId, m)}`);
  await db().runTransaction(async tx => {
    const d = (await tx.get(ref)).data();
    if (!d) throw new HttpError(404, 'not-found', 'Chưa có kỳ lương này.');
    if (!f.from.includes(d.status)) throw new HttpError(409, 'state', 'Trạng thái kỳ lương đã thay đổi, hãy tải lại trang.');
    if (action === 'submit' && ((d.count ?? 0) === 0)) throw new HttpError(400, 'invalid', 'Kỳ lương chưa có dòng nào.');
    tx.update(ref, { status: f.to, history: push(c, d.history, f.label), updatedAt: FieldValue.serverTimestamp() });
  });
  await audit(c, '*', `payroll-${action}`, { month: m });
  return { ok: true };
}
/** Phiếu lương của chính mình: chỉ hiện sau khi kỳ lương đã duyệt. */
export async function myPayslips(c: Ctx) {
  const e = (await db().collection('employees').where('organizationId', '==', c.orgId).where('uid', '==', c.uid).get()).docs[0];
  if (!e) return { items: [] };
  const ls = await db().collection('payrollLines').where('organizationId', '==', c.orgId).where('employeeId', '==', e.id).get(), items: (LineDto & { month: string; status: string; payDate: string })[] = [];
  for (const d of ls.docs) { const p = (await db().doc(`payrollPeriods/${pid(c.orgId, d.data().month)}`).get()).data(); if (p && (p.status === 'approved' || p.status === 'paid')) items.push({ ...mapLine(d.id, d.data()), month: d.data().month, status: p.status, payDate: p.payDate }); }
  return { items: items.sort((a, b) => b.month.localeCompare(a.month)) };
}
