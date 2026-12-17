// Hoa hồng: tính từ hợp đồng đã ký + khoản thu đã nhận (chưa hủy), chia theo `commissionSplits/{contractId}` (mặc định 100% cho người phụ trách).
import { kindKeyOf } from '../payroll-core';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from './firebase-admin';
import { HttpError } from './errors';
import type { Ctx } from './auth';
import type { PayrollSettings } from '../payroll-core';
import { computeAll, eventsFor, parseShares, sharesFor, type CContract, type CommissionResult, type CPay, type Share } from '../commission-core';
import { hrFinance } from '../hr-core';

type Docs = FirebaseFirestore.QueryDocumentSnapshot[];
const db = () => adminDb();
const contractOf = (d: FirebaseFirestore.DocumentData, id: string): CContract => ({ id, code: d.code ?? id, kind: kindKeyOf(d.docKind, (d.doc as { template?: { code?: string } } | null | undefined)?.template?.code), value: Number(d.value) || 0, signedDate: d.signedDate ?? null, status: d.status ?? '', ownerUid: d.ownerUid ?? '' });

/** Hoa hồng của tháng `month` cho từng hồ sơ nhân sự. */
export async function commissionsFor(orgId: string, month: string, s: PayrollSettings, employees: Docs): Promise<Map<string, CommissionResult>> {
  const [cs, ps, sp] = await Promise.all([db().collection('contracts').where('organizationId', '==', orgId).get(), db().collection('receivablePayments').where('organizationId', '==', orgId).get(), db().collection('commissionSplits').where('organizationId', '==', orgId).get()]);
  const byUid = new Map<string, string>(); for (const e of employees) if (e.data().uid) byUid.set(e.data().uid, e.id);
  const pays = new Map<string, CPay[]>(); for (const p of ps.docs) { const d = p.data(); if (d.voided) continue; pays.set(d.contractId, [...(pays.get(d.contractId) ?? []), { contractId: d.contractId, amount: Number(d.amount) || 0, paidDate: String(d.paidDate ?? '') }]); }
  const splits = new Map<string, Share[]>(sp.docs.map(d => [d.data().contractId as string, (d.data().shares ?? []) as Share[]] as [string, Share[]]));
  const lines: Parameters<typeof computeAll>[1] = [];
  for (const cd of cs.docs) {
    const c = contractOf(cd.data(), cd.id);
    for (const ev of eventsFor(c, pays.get(c.id) ?? [], s.commission.onSignPercent, month))
      for (const sh of sharesFor(splits.get(c.id), byUid.get(c.ownerUid) ?? null)) lines.push({ employeeId: sh.employeeId, kind: ev.kind, part: ev.part, code: ev.code, revenue: Math.round(ev.amount * sh.percent / 100) });
  }
  return computeAll(s, lines);
}
export async function listSplits(c: Ctx) {
  if (!hrFinance(c.role)) throw new HttpError(403, 'forbidden', 'Bạn không có quyền xem chia hoa hồng.');
  const [cs, sp, es] = await Promise.all([db().collection('contracts').where('organizationId', '==', c.orgId).get(), db().collection('commissionSplits').where('organizationId', '==', c.orgId).get(), db().collection('employees').where('organizationId', '==', c.orgId).get()]);
  const splits = new Map<string, Share[]>(sp.docs.map(d => [d.data().contractId as string, (d.data().shares ?? []) as Share[]] as [string, Share[]])), byUid = new Map<string, string>(es.docs.filter(e => e.data().uid).map(e => [e.data().uid as string, e.id] as [string, string]));
  const items = cs.docs.map(d => ({ c: contractOf(d.data(), d.id), owner: (d.data().ownerName ?? '') as string, customer: (d.data().customerName ?? '') as string })).filter(x => (x.c.status === 'active' || x.c.status === 'ended') && x.c.signedDate)
    .sort((a, b) => (b.c.signedDate ?? '').localeCompare(a.c.signedDate ?? '')).slice(0, 300)
    .map(x => ({ id: x.c.id, code: x.c.code, kind: x.c.kind, value: x.c.value, signedDate: x.c.signedDate, owner: x.owner, customer: x.customer, ownerEmployeeId: byUid.get(x.c.ownerUid) ?? null, shares: splits.get(x.c.id) ?? [] }));
  return { items, employees: es.docs.filter(e => e.data().workStatus !== 'resigned').map(e => ({ id: e.id, name: `${e.data().code} · ${e.data().fullName}` })).sort((a, b) => a.name.localeCompare(b.name, 'vi')) };
}
export async function saveSplits(c: Ctx, contractId: string, raw: unknown) {
  if (!hrFinance(c.role)) throw new HttpError(403, 'forbidden', 'Bạn không có quyền sửa chia hoa hồng.');
  const k = (await db().doc(`contracts/${contractId}`).get()).data();
  if (!k || k.organizationId !== c.orgId) throw new HttpError(404, 'not-found', 'Không tìm thấy hợp đồng.');
  const p = parseShares((raw as { shares?: unknown })?.shares ?? []); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  for (const s of p.value) if ((await db().doc(`employees/${s.employeeId}`).get()).data()?.organizationId !== c.orgId) throw new HttpError(400, 'invalid', 'Nhân sự không tồn tại.');
  await db().doc(`commissionSplits/${c.orgId}_${contractId}`).set({ organizationId: c.orgId, contractId, shares: p.value, updatedBy: c.uid, updatedAt: FieldValue.serverTimestamp() });
  await db().collection('hrAudit').doc().set({ organizationId: c.orgId, employeeId: '*', actorUid: c.uid, actorName: c.name, action: 'commission-split', detail: { contractId, people: p.value.length }, at: FieldValue.serverTimestamp() });
  return { ok: true };
}
