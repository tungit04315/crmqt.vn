// Dự án triển khai phía máy chủ: mỗi hợp đồng đã ký có tối đa MỘT dự án còn hiệu lực; công việc gắn qua tasks.projectId.
// Mọi thao tác ghi qua transaction, kiểm tra phạm vi và quyền tại đây (không chỉ ẩn nút ở giao diện).
import { FieldValue, Timestamp, type Query } from 'firebase-admin/firestore';
import { adminDb } from './firebase-admin';
import { HttpError } from './errors';
import type { Ctx } from './auth';
import { actorOf, iso } from './opportunities';
import { inScope, type Change } from '../opportunity-core';
import { scopeOf as contractScope, todayVN } from '../contract-core';
import { isOverdue } from '../task-core';
import { contractEligible, DEFAULT_TEMPLATES, effectiveTemplates, overdueOf, P_STATUS_LABEL, parsePhases, parseProject, parseStatusChange, parseTemplates, pcan, phaseSummary, planFromTemplate, projectStats, pscope, TPL_KINDS, type Phase, type PStatus, type POwned, type Templates, type TplKind } from '../project-core';
import { createHash } from 'node:crypto';
import type { EligibleContract, PersonRef, ProjectDetail, ProjectDto, ProjectFlags, ProjectHistoryDto, ProjectListData, ProjectMeta, StaffRef } from '@/types/project';

const LIMIT = 500;
const col = () => adminDb().collection('projects');
const body = (raw: unknown) => (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
const notFound = () => new HttpError(404, 'not-found', 'Không tìm thấy dự án hoặc bạn không có quyền xem.');
const requestIdOf = (raw: unknown) => { const r = body(raw).requestId; if (typeof r !== 'string' || !/^[A-Za-z0-9-]{16,64}$/.test(r)) throw new HttpError(400, 'invalid', 'Thiếu mã yêu cầu.'); return r; };
const hist = (c: Ctx, type: string, changes: Change[], note = '') => ({ type, changes, note, actorUid: c.uid, actorName: c.name, at: FieldValue.serverTimestamp() });
const linkRef = (orgId: string, contractId: string) => adminDb().doc(`projectLinks/${orgId}_${contractId}`);

export interface PDoc {
  organizationId: string; code: string; name: string; description: string; status: PStatus;
  customerId: string; customerCode: string; customerName: string; contractId: string; contractCode: string; contractValue: number;
  managerUid: string; managerName: string; memberUids: string[]; members: PersonRef[]; ownerUid: string; ownerName: string; departmentId: string | null; branchId: string | null;
  startDate: string | null; endDate: string | null; actualStartDate: string | null; actualEndDate: string | null; phases?: Phase[];
  version: number; deletedAt: Timestamp | null; createdAt: Timestamp; updatedAt: Timestamp;
}
const owned = (d: PDoc): POwned => ({ ownerUid: d.ownerUid, departmentId: d.departmentId, managerUid: d.managerUid, memberUids: d.memberUids ?? [], status: d.status });
const ms = (t: unknown) => (t instanceof Timestamp ? t.toMillis() : null);

function dto(id: string, d: PDoc, tasks: { statusGroup: string; progress: number; deadlineAt: unknown; deletedAt: unknown }[], today: string, now: number): ProjectDto {
  const stats = projectStats(tasks.map(t => ({ statusGroup: t.statusGroup, progress: t.progress, deleted: !!t.deletedAt, overdue: isOverdue(t.statusGroup as never, ms(t.deadlineAt), now) })));
  return {
    id, code: d.code, name: d.name, description: d.description ?? '', status: d.status, customerId: d.customerId, customerCode: d.customerCode, customerName: d.customerName,
    contractId: d.contractId, contractCode: d.contractCode, contractValue: d.contractValue ?? 0, managerUid: d.managerUid, managerName: d.managerName, members: d.members ?? [],
    ownerUid: d.ownerUid, ownerName: d.ownerName, departmentId: d.departmentId ?? null, startDate: d.startDate ?? null, endDate: d.endDate ?? null,
    actualStartDate: d.actualStartDate ?? null, actualEndDate: d.actualEndDate ?? null, phases: d.phases ?? [], ...overdueOf(d.status, d.endDate ?? null, today), stats,
    version: d.version, createdAt: iso(d.createdAt) ?? '', updatedAt: iso(d.updatedAt) ?? '',
  };
}
async function tasksOf(orgId: string, ids: string[]) {
  const by = new Map<string, { statusGroup: string; progress: number; deadlineAt: unknown; deletedAt: unknown }[]>();
  for (let i = 0; i < ids.length; i += 30) {
    const snap = await adminDb().collection('tasks').where('organizationId', '==', orgId).where('projectId', 'in', ids.slice(i, i + 30)).get();
    for (const s of snap.docs) { const t = s.data(); (by.get(t.projectId as string) ?? by.set(t.projectId as string, []).get(t.projectId as string)!).push({ statusGroup: t.statusGroup, progress: t.progress ?? 0, deadlineAt: t.deadlineAt, deletedAt: t.deletedAt }); }
  }
  return by;
}
async function loadProject(c: Ctx, id: string) {
  const snap = await col().doc(id).get(), d = snap.data() as PDoc | undefined;
  if (!d || d.organizationId !== c.orgId || d.deletedAt || !pcan.view(actorOf(c), owned(d))) throw notFound();
  return d;
}
const flags = (c: Ctx, d: PDoc): ProjectFlags => { const a = actorOf(c), o = owned(d); return { edit: pcan.edit(a, o), manage: pcan.manage(a, o), status: pcan.nextStatuses(a, o), addTask: pcan.addTask(a, o), remove: pcan.remove(a, o) }; };

export async function listProjects(c: Ctx, f: { customerId?: string; contractId?: string } = {}): Promise<ProjectListData> {
  const a = actorOf(c), s = pscope(a); if (s.kind === 'none') throw new HttpError(403, 'no-scope', s.reason);
  const base = () => col().where('organizationId', '==', c.orgId);
  const qs: Query[] = [s.kind === 'company' ? base() : s.kind === 'department' ? base().where('departmentId', '==', s.departmentId) : base().where('ownerUid', '==', s.uid)];
  if (s.kind !== 'company') qs.push(base().where('memberUids', 'array-contains', c.uid), base().where('managerUid', '==', c.uid));
  const snaps = await Promise.all(qs.map(q => q.limit(LIMIT + 1).get())), seen = new Map<string, PDoc>();
  for (const sn of snaps) for (const x of sn.docs) { const d = x.data() as PDoc; if (!d.deletedAt) seen.set(x.id, d); }
  let rows = [...seen.entries()]; const truncated = snaps.some(sn => sn.size > LIMIT);
  if (f.customerId) rows = rows.filter(([, d]) => d.customerId === f.customerId); if (f.contractId) rows = rows.filter(([, d]) => d.contractId === f.contractId);
  const by = await tasksOf(c.orgId, rows.map(([id]) => id)), today = todayVN(), now = Date.now();
  const items = rows.map(([id, d]) => dto(id, d, by.get(id) ?? [], today, now)).sort((x, y) => y.createdAt.localeCompare(x.createdAt)), counts: Record<string, number> = {};
  for (const i of items) counts[i.status] = (counts[i.status] ?? 0) + 1;
  return { items, truncated, counts, can: { create: pcan.create(a) } };
}
export async function getProject(c: Ctx, id: string): Promise<ProjectDetail> {
  const d = await loadProject(c, id), [by, hs] = await Promise.all([tasksOf(c.orgId, [id]), col().doc(id).collection('history').orderBy('at', 'desc').limit(100).get()]);
  const h = (x: { id: string; data: () => Record<string, unknown> }): ProjectHistoryDto => { const v = x.data(); return { id: x.id, type: v.type as string, changes: (v.changes as Change[]) ?? [], note: (v.note as string) ?? '', actorName: (v.actorName as string) ?? '', at: iso(v.at) ?? '' }; };
  return { project: dto(id, d, by.get(id) ?? [], todayVN(), Date.now()), history: hs.docs.map(h), can: flags(c, d) };
}

/** Danh sách nhân sự chọn làm quản lý / thành viên (người đang hoạt động trong tổ chức; trưởng phòng chỉ chọn trong phòng mình) và hợp đồng đủ điều kiện chưa có dự án. */
export async function projectMeta(c: Ctx): Promise<ProjectMeta> {
  const a = actorOf(c), can = pcan.create(a); if (!can) return { staff: [], contracts: [], canTemplate: false, can: { create: false } };
  const [users, cs, links] = await Promise.all([adminDb().collection('users').where('organizationId', '==', c.orgId).where('status', '==', 'active').get(),
    adminDb().collection('contracts').where('organizationId', '==', c.orgId).get(), adminDb().collection('projectLinks').where('organizationId', '==', c.orgId).get()]);
  const staff: StaffRef[] = users.docs.map(u => { const v = u.data(); return { uid: u.id, displayName: (v.displayName || v.email || u.id) as string, role: v.role as string, departmentId: (v.departmentId ?? null) as string | null }; })
    .filter(u => c.role !== 'manager' || u.departmentId === c.departmentId).sort((x, y) => x.displayName.localeCompare(y.displayName, 'vi')).map(({ uid, displayName, role }) => ({ uid, displayName, role }));
  const used = new Set(links.docs.map(l => l.data().contractId as string)), cscope = contractScope(a);
  const contracts: EligibleContract[] = cs.docs.filter(x => { const d = x.data(); return !d.deletedAt && !used.has(x.id) && contractEligible({ status: d.status, signedDate: d.signedDate ?? null }) && inScope(cscope, { ownerUid: d.ownerUid, departmentId: d.departmentId ?? null }); })
    .map(x => { const d = x.data(); return { docKind: (['web', 'seo', 'tick'].includes(d.docKind) ? d.docKind : null) as EligibleContract['docKind'], id: x.id, code: d.code as string, title: d.title as string, customerName: (d.customerName ?? '') as string, value: Number(d.value) || 0, signedDate: (d.signedDate ?? null) as string | null, endDate: (d.endDate ?? null) as string | null, ownerName: (d.ownerName ?? '') as string }; })
    .sort((x, y) => (y.signedDate ?? '').localeCompare(x.signedDate ?? ''));
  return { staff, contracts, canTemplate: TEMPLATE_ROLES.includes(c.role), can: { create: true } };
}
async function people(c: Ctx, uids: string[]) {
  const out = new Map<string, PersonRef & { departmentId: string | null }>(), db = adminDb();
  const snaps = await db.getAll(...[...new Set(uids)].map(u => db.doc(`users/${u}`)));
  for (const s of snaps) { const v = s.data(); if (v && v.organizationId === c.orgId && v.status === 'active') out.set(s.id, { uid: s.id, name: (v.displayName || v.email || s.id) as string, departmentId: (v.departmentId ?? null) as string | null }); }
  return out;
}

export async function createProject(c: Ctx, raw: unknown) {
  const a = actorOf(c); if (!pcan.create(a)) throw new HttpError(403, 'forbidden', 'Chỉ Quản lý trở lên được tạo dự án.');
  const b = body(raw), requestId = requestIdOf(raw), contractId = typeof b.contractId === 'string' ? b.contractId : '';
  const p = parseProject(raw); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  const db = adminDb(), cd = contractId ? (await db.doc(`contracts/${contractId}`).get()).data() : undefined;
  if (!cd || cd.organizationId !== c.orgId || cd.deletedAt || !inScope(contractScope(a), { ownerUid: cd.ownerUid, departmentId: cd.departmentId ?? null })) throw new HttpError(404, 'not-found', 'Không tìm thấy hợp đồng hoặc bạn không có quyền xem.');
  if (!contractEligible({ status: cd.status, signedDate: cd.signedDate ?? null })) throw new HttpError(409, 'contract-not-signed', 'Chỉ lập dự án cho hợp đồng đã ký.');
  const ppl = await people(c, [p.value.managerUid, ...p.value.memberUids]), mgr = ppl.get(p.value.managerUid);
  if (!mgr) throw new HttpError(400, 'invalid', 'Người quản lý dự án không tồn tại hoặc đã ngừng hoạt động.');
  if (p.value.memberUids.some(u => !ppl.has(u))) throw new HttpError(400, 'invalid', 'Có thành viên không tồn tại hoặc đã ngừng hoạt động.');
  if (c.role === 'manager' && [...ppl.values()].some(x => x.departmentId !== c.departmentId)) throw new HttpError(403, 'forbidden', 'Trưởng phòng chỉ chọn nhân sự trong phòng mình.');
  const ref = col().doc(`${c.uid.slice(0, 10)}_${requestId}`), counter = db.doc(`counters/${c.orgId}_project`), link = linkRef(c.orgId, contractId);
  const kind = (['web', 'seo', 'tick'].includes(cd.docKind) ? cd.docKind : null) as TplKind | null;
  const plan = b.useTemplate === true && kind ? planFromTemplate((await loadTemplates(c.orgId))[kind], p.value.startDate, p.value.endDate) : null;
  const res = await db.runTransaction(async tx => {
    const [ex, cn, ln] = await Promise.all([tx.get(ref), tx.get(counter), tx.get(link)]);
    if (ex.exists) return { id: ref.id, duplicate: true };
    if (ln.exists) throw new HttpError(409, 'duplicate-contract', 'Hợp đồng này đã có dự án. Mỗi hợp đồng chỉ có một dự án (hủy dự án cũ nếu muốn lập lại).');
    const n = ((cn.data()?.value as number | undefined) ?? 0) + 1, code = `DA${String(n).padStart(5, '0')}`, now = FieldValue.serverTimestamp();
    tx.set(counter, { value: n });
    tx.set(ref, { organizationId: c.orgId, code, name: p.value.name, description: p.value.description, status: 'not_started', customerId: cd.customerId, customerCode: cd.customerCode ?? '', customerName: cd.customerName ?? '',
      contractId, contractCode: cd.code ?? '', contractValue: Number(cd.value) || 0, managerUid: mgr.uid, managerName: mgr.name, memberUids: p.value.memberUids, members: p.value.memberUids.map(u => ({ uid: u, name: ppl.get(u)!.name })),
      ownerUid: cd.ownerUid, ownerName: cd.ownerName ?? '', departmentId: cd.departmentId ?? null, branchId: cd.branchId ?? null, startDate: p.value.startDate, endDate: p.value.endDate, actualStartDate: null, actualEndDate: null, phases: plan?.phases ?? [],
      version: 1, createdBy: c.uid, createdByName: c.name, updatedBy: c.uid, createdAt: now, updatedAt: now, deletedAt: null });
    tx.set(link, { organizationId: c.orgId, contractId, projectId: ref.id });
    tx.set(ref.collection('history').doc(), hist(c, 'created', [], `Lập dự án từ hợp đồng ${cd.code ?? ''}${plan ? ` (theo mẫu: ${plan.phases.length} giai đoạn, ${plan.tasks.length} công việc)` : ''}`));
    return { id: ref.id, duplicate: false };
  });
  if (res.duplicate || !plan) return { ...res, tasksCreated: 0, tasksFailed: 0 };
  return { ...res, ...(await createTemplateTasks(c, ref.id, { customerId: cd.customerId, contractId, managerUid: mgr.uid }, plan.tasks)) };
}
/** Tạo công việc mẫu qua đúng nghiệp vụ Công việc (phân quyền, mã CV, lịch sử). Giao cho người quản lý dự án; nếu không giao được thì giao cho người lập dự án. Mã yêu cầu cố định theo dự án + số thứ tự nên chạy lại không tạo trùng. */
async function createTemplateTasks(c: Ctx, projectId: string, ref: { customerId: string; contractId: string; managerUid: string }, tasks: { title: string; phaseName: string; dueDate: string | null }[]) {
  const { createTask } = await import('./tasks'); let ok = 0, failed = 0;
  for (let i = 0; i < tasks.length; i++) {
    const t = tasks[i], requestId = createHash('sha1').update(`${projectId}:${i}`).digest('hex').slice(0, 32);
    const input = { requestId, title: t.title, description: `Giai đoạn: ${t.phaseName}`, projectId, customerId: ref.customerId, contractId: ref.contractId, ...(t.dueDate ? { deadlineAt: `${t.dueDate}T23:59:00+07:00` } : {}) };
    const tries = [{ ...input, ownerUid: ref.managerUid }, { ...input, ownerUid: c.uid }, { ...input, ownerUid: c.uid, customerId: null }]; let done = false, last: unknown = null;
    for (const body of tries) { try { await createTask(c, body); done = true; break; } catch (e) { last = e; if (!(e instanceof HttpError)) break; } }
    if (done) ok++; else { failed++; console.error('[projects] tạo công việc mẫu lỗi', last instanceof Error ? last.message : last); }
  }
  return { tasksCreated: ok, tasksFailed: failed };
}

// ---------------- Giai đoạn ----------------
export async function updatePhases(c: Ctx, id: string, raw: unknown) {
  const b = body(raw), version = Number(b.version), p = parsePhases(b.phases); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  if (!Number.isInteger(version)) throw new HttpError(400, 'invalid', 'Thiếu phiên bản dữ liệu. Vui lòng tải lại trang.');
  const a = actorOf(c), pre = await loadProject(c, id); if (!pcan.edit(a, owned(pre))) throw new HttpError(403, 'forbidden', 'Bạn không có quyền sửa giai đoạn của dự án này.');
  const ref = col().doc(id);
  return adminDb().runTransaction(async tx => {
    const snap = await tx.get(ref), d = snap.data() as PDoc | undefined; if (!d || d.organizationId !== c.orgId || d.deletedAt) throw notFound();
    if (d.version !== version) throw new HttpError(409, 'conflict', 'Dự án vừa được người khác thay đổi. Vui lòng tải lại trang.');
    const before = JSON.stringify(d.phases ?? []); if (before === JSON.stringify(p.value)) return { id, changed: false };
    const o = phaseSummary(d.phases ?? []), n = phaseSummary(p.value);
    tx.update(ref, { phases: p.value, version: d.version + 1, updatedBy: c.uid, updatedAt: FieldValue.serverTimestamp() });
    tx.set(ref.collection('history').doc(), hist(c, 'phases', [{ field: 'phases', label: 'Giai đoạn hoàn thành', from: `${o.done}/${o.total}`, to: `${n.done}/${n.total}` }], `${p.value.length} giai đoạn`));
    return { id, changed: true };
  });
}

// ---------------- Mẫu giai đoạn & công việc ----------------
export const TEMPLATE_ROLES = ['super_admin', 'director'];
async function loadTemplates(orgId: string): Promise<Templates> { return effectiveTemplates((await adminDb().doc(`projectTemplates/${orgId}`).get()).data()); }
export async function getTemplates(c: Ctx) {
  if (!pcan.create(actorOf(c))) throw new HttpError(403, 'forbidden', 'Bạn không có quyền xem mẫu dự án.');
  return { templates: await loadTemplates(c.orgId), defaults: DEFAULT_TEMPLATES, can: { edit: TEMPLATE_ROLES.includes(c.role) } };
}
export async function saveTemplates(c: Ctx, raw: unknown) {
  if (!TEMPLATE_ROLES.includes(c.role)) throw new HttpError(403, 'forbidden', 'Chỉ Quản trị viên và Giám đốc được sửa mẫu dự án.');
  const p = parseTemplates(raw); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  await adminDb().doc(`projectTemplates/${c.orgId}`).set({ ...Object.fromEntries(TPL_KINDS.map(k => [k, p.value[k]])), organizationId: c.orgId, updatedBy: c.uid, updatedByName: c.name, updatedAt: FieldValue.serverTimestamp() });
  return { templates: p.value };
}

const fmt = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : String(v));
export async function updateProject(c: Ctx, id: string, raw: unknown) {
  const b = body(raw), version = Number(b.version), p = parseProject(raw); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  if (!Number.isInteger(version)) throw new HttpError(400, 'invalid', 'Thiếu phiên bản dữ liệu. Vui lòng tải lại trang.');
  const a = actorOf(c), pre = await loadProject(c, id); if (!pcan.edit(a, owned(pre))) throw new HttpError(403, 'forbidden', 'Bạn không có quyền sửa dự án này.');
  const mgrChange = p.value.managerUid !== pre.managerUid; if (mgrChange && !pcan.manage(a, owned(pre))) throw new HttpError(403, 'forbidden', 'Chỉ Quản lý trở lên được đổi người quản lý dự án.');
  const ppl = await people(c, [p.value.managerUid, ...p.value.memberUids]), mgr = ppl.get(p.value.managerUid);
  if (!mgr) throw new HttpError(400, 'invalid', 'Người quản lý dự án không tồn tại hoặc đã ngừng hoạt động.');
  if (p.value.memberUids.some(u => !ppl.has(u))) throw new HttpError(400, 'invalid', 'Có thành viên không tồn tại hoặc đã ngừng hoạt động.');
  if (c.role === 'manager' && [...ppl.values()].some(x => x.departmentId !== c.departmentId && x.uid !== pre.managerUid && !pre.memberUids.includes(x.uid))) throw new HttpError(403, 'forbidden', 'Trưởng phòng chỉ chọn nhân sự trong phòng mình.');
  const ref = col().doc(id);
  return adminDb().runTransaction(async tx => {
    const snap = await tx.get(ref), d = snap.data() as PDoc | undefined; if (!d || d.organizationId !== c.orgId || d.deletedAt) throw notFound();
    if (d.version !== version) throw new HttpError(409, 'conflict', 'Dự án vừa được người khác thay đổi. Vui lòng tải lại trang.');
    const v = p.value, members = v.memberUids.map(u => ({ uid: u, name: ppl.get(u)!.name })), changes: Change[] = [];
    const diff = (field: string, label: string, from: unknown, to: unknown) => { if (fmt(from) !== fmt(to)) changes.push({ field, label, from: fmt(from), to: fmt(to) }); };
    diff('name', 'Tên dự án', d.name, v.name); diff('description', 'Mô tả', d.description, v.description); diff('managerUid', 'Người quản lý', d.managerName, mgr.name);
    diff('startDate', 'Ngày bắt đầu', d.startDate, v.startDate); diff('endDate', 'Ngày kết thúc dự kiến', d.endDate, v.endDate);
    diff('members', 'Thành viên', (d.members ?? []).map(m => m.name).join(', '), members.map(m => m.name).join(', '));
    if (!changes.length) return { id, changed: false };
    tx.update(ref, { name: v.name, description: v.description, managerUid: mgr.uid, managerName: mgr.name, memberUids: v.memberUids, members, startDate: v.startDate, endDate: v.endDate, version: d.version + 1, updatedBy: c.uid, updatedAt: FieldValue.serverTimestamp() });
    tx.set(ref.collection('history').doc(), hist(c, 'updated', changes));
    return { id, changed: true };
  });
}

export async function changeProjectStatus(c: Ctx, id: string, raw: unknown) {
  const p = parseStatusChange(raw); if (!p.ok) throw new HttpError(400, 'invalid', p.error);
  const a = actorOf(c), pre = await loadProject(c, id);
  if (!pcan.nextStatuses(a, owned(pre)).includes(p.value.status)) throw new HttpError(403, 'forbidden', `Bạn không thể chuyển dự án từ “${P_STATUS_LABEL[pre.status]}” sang “${P_STATUS_LABEL[p.value.status]}”.`);
  const ref = col().doc(id), today = todayVN();
  return adminDb().runTransaction(async tx => {
    const snap = await tx.get(ref), d = snap.data() as PDoc | undefined; if (!d || d.organizationId !== c.orgId || d.deletedAt) throw notFound();
    if (d.version !== p.value.version) throw new HttpError(409, 'conflict', 'Dự án vừa được người khác thay đổi. Vui lòng tải lại trang.');
    if (d.status !== pre.status) throw new HttpError(409, 'conflict', 'Trạng thái dự án vừa thay đổi. Vui lòng tải lại trang.');
    const to = p.value.status, upd: Record<string, unknown> = { status: to, version: d.version + 1, updatedBy: c.uid, updatedAt: FieldValue.serverTimestamp() };
    if (to === 'in_progress' && !d.actualStartDate) upd.actualStartDate = today;
    if (to === 'completed') upd.actualEndDate = today; if (d.status === 'completed' && to === 'in_progress') upd.actualEndDate = null;
    tx.update(ref, upd);
    if (to === 'cancelled') tx.delete(linkRef(c.orgId, d.contractId)); // nhả hợp đồng để có thể lập dự án khác
    tx.set(ref.collection('history').doc(), hist(c, 'status', [{ field: 'status', label: 'Trạng thái', from: P_STATUS_LABEL[d.status], to: P_STATUS_LABEL[to] }], p.value.note));
    return { id, status: to };
  });
}
export async function removeProject(c: Ctx, id: string) {
  const a = actorOf(c), pre = await loadProject(c, id); if (!pcan.remove(a, owned(pre))) throw new HttpError(403, 'forbidden', 'Chỉ xóa được dự án “Chưa bắt đầu” hoặc “Đã hủy” và bạn phải là Quản lý trở lên.');
  const ref = col().doc(id);
  await adminDb().runTransaction(async tx => {
    const snap = await tx.get(ref), d = snap.data() as PDoc | undefined; if (!d || d.organizationId !== c.orgId || d.deletedAt) throw notFound();
    tx.update(ref, { deletedAt: FieldValue.serverTimestamp(), updatedBy: c.uid, updatedAt: FieldValue.serverTimestamp() }); tx.delete(linkRef(c.orgId, d.contractId));
    tx.set(ref.collection('history').doc(), hist(c, 'deleted', []));
  });
  return { id };
}
/** Công việc chỉ được gắn vào dự án đang mở mà người tạo được phép thêm việc. Trả về mã dự án để hiển thị. */
export async function assertProjectForTask(c: Ctx, projectId: string) {
  const snap = await col().doc(projectId).get(), d = snap.data() as PDoc | undefined;
  if (!d || d.organizationId !== c.orgId || d.deletedAt) throw new HttpError(400, 'bad-project', 'Dự án không tồn tại hoặc đã bị xóa.');
  if (!pcan.addTask(actorOf(c), owned(d))) throw new HttpError(403, 'forbidden', 'Bạn không có quyền thêm công việc vào dự án này (hoặc dự án đã đóng).');
  return { code: d.code, name: d.name };
}
