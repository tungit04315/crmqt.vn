// Dự án triển khai: quy tắc nghiệp vụ THUẦN (không Firebase) dùng chung cho máy chủ, giao diện và kiểm thử.
// Quan hệ: Hợp đồng (đã ký) → Dự án (đúng một dự án còn hiệu lực cho mỗi hợp đồng) → Công việc (tasks.projectId).
import { CONTRACT_MANAGER_ROLES, scopeOf as contractScope } from './contract-core';
import { inScope, type Actor } from './opportunity-core';

type R<T> = { ok: true; value: T } | { ok: false; error: string };
export const PROJECT_STATUSES = ['not_started', 'in_progress', 'on_hold', 'pending_acceptance', 'completed', 'cancelled'] as const;
export type PStatus = (typeof PROJECT_STATUSES)[number];
export const P_STATUS_LABEL: Record<PStatus, string> = { not_started: 'Chưa bắt đầu', in_progress: 'Đang thực hiện', on_hold: 'Tạm dừng', pending_acceptance: 'Chờ nghiệm thu', completed: 'Hoàn thành', cancelled: 'Đã hủy' };
export const P_STATUS_COLOR: Record<PStatus, string> = { not_started: 'bg-slate-100 text-slate-600', in_progress: 'bg-blue-50 text-blue-700', on_hold: 'bg-amber-50 text-amber-700', pending_acceptance: 'bg-violet-50 text-violet-700', completed: 'bg-emerald-50 text-emerald-700', cancelled: 'bg-red-50 text-red-500' };
/** Trạng thái được chuyển tới từ trạng thái hiện tại. `completed → in_progress` (mở lại) và `cancelled` chỉ vai trò quản lý. */
export const P_NEXT: Record<PStatus, PStatus[]> = {
  not_started: ['in_progress', 'cancelled'], in_progress: ['on_hold', 'pending_acceptance', 'cancelled'], on_hold: ['in_progress', 'cancelled'],
  pending_acceptance: ['in_progress', 'completed', 'cancelled'], completed: ['in_progress'], cancelled: [],
};
export const NOTE_REQUIRED: PStatus[] = ['on_hold', 'cancelled'];
export const isLive = (s: PStatus) => s !== 'cancelled';
export const isOpen = (s: PStatus) => s !== 'completed' && s !== 'cancelled';
export const MAX_MEMBERS = 30;

export const PROJECT_MANAGE_ROLES = CONTRACT_MANAGER_ROLES; // tạo, giao người quản lý, hủy, xóa, mở lại
/** Hợp đồng đủ điều kiện để lập dự án: đã ký (đang hiệu lực / đã kết thúc) và có ngày ký. */
export const contractEligible = (c: { status: string; signedDate: string | null }) => (c.status === 'active' || c.status === 'ended') && !!c.signedDate;

export interface POwned { ownerUid: string; departmentId: string | null; managerUid: string; memberUids: string[]; status: PStatus }
const involved = (a: Actor, o: POwned) => o.managerUid === a.uid || o.memberUids.includes(a.uid);
export const pscope = (a: Actor) => contractScope(a);
export const pcan = {
  create: (a: Actor) => PROJECT_MANAGE_ROLES.includes(a.role) && pscope(a).kind !== 'none',
  view: (a: Actor, o: POwned) => involved(a, o) || inScope(pscope(a), o),
  manage: (a: Actor, o: POwned) => PROJECT_MANAGE_ROLES.includes(a.role) && inScope(pscope(a), o),
  edit: (a: Actor, o: POwned) => isLive(o.status) && (pcan.manage(a, o) || o.managerUid === a.uid),
  /** Trạng thái người này được chuyển tới. */
  nextStatuses: (a: Actor, o: POwned): PStatus[] => {
    const mgr = pcan.manage(a, o), pm = o.managerUid === a.uid; if (!mgr && !pm) return [];
    return P_NEXT[o.status].filter(s => mgr || (s !== 'cancelled' && !(o.status === 'completed')));
  },
  addTask: (a: Actor, o: POwned) => isOpen(o.status) && (pcan.manage(a, o) || involved(a, o)),
  remove: (a: Actor, o: POwned) => pcan.manage(a, o) && (o.status === 'not_started' || o.status === 'cancelled'),
};

// ---------------- Kiểm tra dữ liệu ----------------
const obj = (raw: unknown) => (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
export const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
export interface ProjectInput { name: string; description: string; managerUid: string; memberUids: string[]; startDate: string | null; endDate: string | null }
export function parseProject(raw: unknown): R<ProjectInput> {
  const b = obj(raw), name = str(b.name), description = str(b.description), managerUid = str(b.managerUid);
  if (!name) return { ok: false, error: 'Vui lòng nhập tên dự án.' };
  if (name.length > 200) return { ok: false, error: 'Tên dự án tối đa 200 ký tự.' };
  if (description.length > 4000) return { ok: false, error: 'Mô tả tối đa 4000 ký tự.' };
  if (!managerUid) return { ok: false, error: 'Vui lòng chọn người quản lý dự án.' };
  const mem = Array.isArray(b.memberUids) ? [...new Set(b.memberUids.filter((x): x is string => typeof x === 'string' && !!x.trim()).map(x => x.trim()))].filter(u => u !== managerUid) : [];
  if (mem.length > MAX_MEMBERS) return { ok: false, error: `Tối đa ${MAX_MEMBERS} thành viên.` };
  const date = (v: unknown, label: string): R<string | null> => (v === undefined || v === null || v === '' ? { ok: true, value: null } : isDate(v) ? { ok: true, value: v } : { ok: false, error: `${label} không hợp lệ.` });
  const s = date(b.startDate, 'Ngày bắt đầu'); if (!s.ok) return s; const e = date(b.endDate, 'Ngày kết thúc dự kiến'); if (!e.ok) return e;
  if (s.value && e.value && e.value < s.value) return { ok: false, error: 'Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.' };
  return { ok: true, value: { name, description, managerUid, memberUids: mem, startDate: s.value, endDate: e.value } };
}
export function parseStatusChange(raw: unknown): R<{ status: PStatus; note: string; version: number }> {
  const b = obj(raw), status = str(b.status) as PStatus, note = str(b.note), version = Number(b.version);
  if (!PROJECT_STATUSES.includes(status)) return { ok: false, error: 'Trạng thái không hợp lệ.' };
  if (!Number.isInteger(version)) return { ok: false, error: 'Thiếu phiên bản dữ liệu. Vui lòng tải lại trang.' };
  if (NOTE_REQUIRED.includes(status) && !note) return { ok: false, error: `Vui lòng nhập lý do khi chuyển sang “${P_STATUS_LABEL[status]}”.` };
  if (note.length > 1000) return { ok: false, error: 'Ghi chú tối đa 1000 ký tự.' };
  return { ok: true, value: { status, note, version } };
}

// ---------------- Tiến độ & quá hạn ----------------
export interface TaskLite { statusGroup: string; progress: number; overdue?: boolean; deleted?: boolean }
/** Tiến độ = trung bình tiến độ các công việc (việc xong = 100, việc hủy và việc đã xóa không tính). Chưa có việc nào → 0. Chưa xong hết thì tối đa 99. */
export function projectStats(tasks: TaskLite[]): { total: number; done: number; overdue: number; progress: number } {
  const live = tasks.filter(t => !t.deleted && t.statusGroup !== 'cancelled'); if (!live.length) return { total: 0, done: 0, overdue: 0, progress: 0 };
  const done = live.filter(t => t.statusGroup === 'done').length, sum = live.reduce((s, t) => s + (t.statusGroup === 'done' ? 100 : Math.max(0, Math.min(100, Number(t.progress) || 0))), 0);
  const pct = Math.round(sum / live.length);
  return { total: live.length, done, overdue: live.filter(t => t.overdue).length, progress: done === live.length ? 100 : Math.min(99, pct) };
}
export const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000);
/** Dự án quá hạn: còn mở và đã qua ngày kết thúc dự kiến. */
export function overdueOf(status: PStatus, endDate: string | null, today: string): { overdue: boolean; overdueDays: number } {
  if (!isOpen(status) || !endDate || endDate >= today) return { overdue: false, overdueDays: 0 };
  return { overdue: true, overdueDays: dayDiff(today, endDate) };
}
