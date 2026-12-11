// Dự án triển khai: quy tắc nghiệp vụ THUẦN (không Firebase) dùng chung cho máy chủ, giao diện và kiểm thử.
// Quan hệ: Hợp đồng (đã ký) → Dự án (đúng một dự án còn hiệu lực cho mỗi hợp đồng) → Công việc (tasks.projectId).
import { CONTRACT_MANAGER_ROLES, scopeOf as contractScope } from './contract-core';
import { inScope, type Actor } from './opportunity-core';
import { addDays } from './quotation-core';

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

// ---------------- Giai đoạn (milestone) ----------------
export const PHASE_STATUSES = ['todo', 'doing', 'done'] as const;
export type PhaseStatus = (typeof PHASE_STATUSES)[number];
export const PHASE_LABEL: Record<PhaseStatus, string> = { todo: 'Chưa làm', doing: 'Đang làm', done: 'Hoàn thành' };
export const MAX_PHASES = 20;
export interface Phase { id: string; name: string; dueDate: string | null; status: PhaseStatus }
const newId = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0');
export function parsePhases(raw: unknown, genId: () => string = newId): R<Phase[]> {
  if (!Array.isArray(raw)) return { ok: false, error: 'Danh sách giai đoạn không hợp lệ.' };
  if (raw.length > MAX_PHASES) return { ok: false, error: `Tối đa ${MAX_PHASES} giai đoạn.` };
  const out: Phase[] = [], seen = new Set<string>();
  for (const x of raw) {
    const b = obj(x), name = str(b.name), status = (str(b.status) || 'todo') as PhaseStatus;
    if (!name) return { ok: false, error: 'Giai đoạn phải có tên.' }; if (name.length > 100) return { ok: false, error: 'Tên giai đoạn tối đa 100 ký tự.' };
    if (!PHASE_STATUSES.includes(status)) return { ok: false, error: 'Trạng thái giai đoạn không hợp lệ.' };
    const due = b.dueDate === undefined || b.dueDate === null || b.dueDate === '' ? null : b.dueDate; if (due !== null && !isDate(due)) return { ok: false, error: `Hạn của giai đoạn “${name}” không hợp lệ.` };
    let id = str(b.id); if (!/^[a-z0-9]{4,12}$/.test(id) || seen.has(id)) id = genId(); seen.add(id);
    out.push({ id, name, dueDate: due as string | null, status });
  }
  return { ok: true, value: out };
}
/** Số giai đoạn đã xong / tổng. */
export const phaseSummary = (ph: Phase[]) => ({ total: ph.length, done: ph.filter(p => p.status === 'done').length });
export const phaseOverdue = (p: Phase, today: string) => p.status !== 'done' && !!p.dueDate && p.dueDate < today;

// ---------------- Mẫu giai đoạn & công việc theo loại dịch vụ ----------------
export const TPL_KINDS = ['web', 'seo', 'tick'] as const;
export type TplKind = (typeof TPL_KINDS)[number];
export const TPL_LABEL: Record<TplKind, string> = { web: 'Thiết kế Website', seo: 'Dịch vụ SEO', tick: 'Tích xanh Meta' };
/** `percent`: tỷ trọng thời gian của giai đoạn trong cả dự án (các giai đoạn được chuẩn hóa nên không cần cộng đúng 100). */
export interface TplPhase { name: string; percent: number; tasks: string[] }
export type Templates = Record<TplKind, TplPhase[]>;
export const DEFAULT_TEMPLATES: Templates = {
  web: [
    { name: 'Khảo sát & thiết kế', percent: 20, tasks: ['Họp khảo sát yêu cầu với khách', 'Chốt sơ đồ trang (sitemap) và bố cục (wireframe)', 'Thiết kế giao diện (mockup)', 'Khách duyệt thiết kế'] },
    { name: 'Lập trình', percent: 35, tasks: ['Dựng giao diện responsive', 'Lập trình chức năng theo hợp đồng', 'Tích hợp biểu mẫu liên hệ, chat, công cụ thống kê'] },
    { name: 'Nội dung', percent: 15, tasks: ['Thu thập nội dung, hình ảnh từ khách', 'Nhập nội dung các trang', 'Tối ưu SEO cơ bản (tiêu đề, mô tả, ảnh)'] },
    { name: 'Kiểm thử & chạy thử', percent: 20, tasks: ['Kiểm thử trên các trình duyệt và thiết bị', 'Sửa lỗi theo phản hồi của khách', 'Cấu hình tên miền, hosting, SSL'] },
    { name: 'Bàn giao', percent: 10, tasks: ['Hướng dẫn khách sử dụng trang quản trị', 'Bàn giao tài khoản và tài liệu', 'Lập biên bản nghiệm thu'] },
  ],
  seo: [
    { name: 'Khảo sát & lập kế hoạch', percent: 15, tasks: ['Đánh giá (audit) website hiện trạng', 'Nghiên cứu từ khóa', 'Lập kế hoạch SEO và chỉ tiêu (KPI) với khách'] },
    { name: 'Tối ưu kỹ thuật & on-page', percent: 25, tasks: ['Tối ưu tiêu đề, mô tả, heading các trang chính', 'Tối ưu tốc độ và lỗi kỹ thuật', 'Cấu hình sitemap, robots, dữ liệu có cấu trúc'] },
    { name: 'Nội dung & backlink', percent: 40, tasks: ['Viết và đăng bài chuẩn SEO theo kế hoạch tháng', 'Xây dựng backlink chất lượng', 'Tối ưu hồ sơ Google Business'] },
    { name: 'Báo cáo & điều chỉnh', percent: 20, tasks: ['Báo cáo thứ hạng từ khóa hằng tháng', 'Điều chỉnh chiến lược theo kết quả', 'Tổng kết và nghiệm thu với khách'] },
  ],
  tick: [
    { name: 'Chuẩn bị hồ sơ', percent: 30, tasks: ['Thu thập giấy tờ pháp lý của doanh nghiệp / cá nhân', 'Kiểm tra trang đủ điều kiện (nội dung, độ hoàn thiện, số liệu)', 'Chuẩn bị tài liệu chứng minh thương hiệu (website, báo chí)'] },
    { name: 'Nộp xác minh', percent: 20, tasks: ['Gửi yêu cầu xác minh lên Meta', 'Theo dõi trạng thái và bổ sung hồ sơ nếu được yêu cầu'] },
    { name: 'Xử lý phản hồi', percent: 40, tasks: ['Theo dõi phản hồi từ Meta', 'Bổ sung hoặc khiếu nại nếu bị từ chối'] },
    { name: 'Bàn giao', percent: 10, tasks: ['Xác nhận tích xanh hiển thị', 'Hướng dẫn khách duy trì điều kiện giữ tích', 'Lập biên bản nghiệm thu'] },
  ],
};
export const MAX_TPL_PHASES = 12, MAX_TPL_TASKS = 20;
export function parseTemplates(raw: unknown): R<Templates> {
  const b = obj(raw), out = {} as Templates;
  for (const k of TPL_KINDS) {
    const arr = b[k]; if (!Array.isArray(arr)) return { ok: false, error: `Thiếu mẫu “${TPL_LABEL[k]}”.` };
    if (arr.length > MAX_TPL_PHASES) return { ok: false, error: `Mẫu “${TPL_LABEL[k]}” tối đa ${MAX_TPL_PHASES} giai đoạn.` };
    out[k] = [];
    for (const x of arr) {
      const o = obj(x), name = str(o.name), percent = Number(o.percent), tasks = Array.isArray(o.tasks) ? o.tasks.map(str).filter(Boolean) : [];
      if (!name || name.length > 100) return { ok: false, error: `Tên giai đoạn trong mẫu “${TPL_LABEL[k]}” phải từ 1 đến 100 ký tự.` };
      if (!Number.isFinite(percent) || percent <= 0 || percent > 100) return { ok: false, error: `Tỷ trọng của “${name}” phải từ 1 đến 100.` };
      if (tasks.length > MAX_TPL_TASKS || tasks.some(t => t.length > 200)) return { ok: false, error: `Giai đoạn “${name}”: tối đa ${MAX_TPL_TASKS} công việc, mỗi việc tối đa 200 ký tự.` };
      out[k].push({ name, percent: Math.round(percent), tasks });
    }
  }
  return { ok: true, value: out };
}
/** Mẫu hiệu lực: mẫu đã lưu của doanh nghiệp, thiếu loại nào thì dùng mẫu mặc định. */
export const effectiveTemplates = (stored: unknown): Templates => { const b = obj(stored), out = { ...DEFAULT_TEMPLATES }; for (const k of TPL_KINDS) if (Array.isArray(b[k])) { const p = parseTemplates({ ...DEFAULT_TEMPLATES, [k]: b[k] }); if (p.ok) out[k] = p.value[k]; } return out; };
/** Văn bản soạn mẫu: "## Tên giai đoạn | 20" rồi mỗi việc một dòng bắt đầu bằng "- ". */
export const templateToText = (t: TplPhase[]) => t.map(p => `## ${p.name} | ${p.percent}\n${p.tasks.map(x => `- ${x}`).join('\n')}`).join('\n\n');
export function textToTemplate(text: string): R<TplPhase[]> {
  const out: TplPhase[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim(); if (!line) continue;
    if (line.startsWith('##')) { const [name, pct] = line.slice(2).split('|'); const percent = pct === undefined ? 10 : Number(pct.trim()); if (!name.trim() || !Number.isFinite(percent)) return { ok: false, error: `Dòng giai đoạn không hợp lệ: “${line}”. Dạng đúng: ## Tên giai đoạn | 20` }; out.push({ name: name.trim(), percent, tasks: [] }); }
    else if (line.startsWith('-')) { if (!out.length) return { ok: false, error: 'Công việc phải nằm dưới một dòng giai đoạn (## …).' }; const t = line.replace(/^-+\s*/, ''); if (t) out[out.length - 1].tasks.push(t); }
    else return { ok: false, error: `Dòng không hợp lệ: “${line}”. Giai đoạn bắt đầu bằng ##, công việc bắt đầu bằng -.` };
  }
  return { ok: true, value: out };
}
/** Dựng giai đoạn và công việc từ mẫu. Hạn mỗi giai đoạn chia theo tỷ trọng giữa ngày bắt đầu và kết thúc (thiếu một trong hai → không đặt hạn). */
export function planFromTemplate(tpl: TplPhase[], start: string | null, end: string | null, genId: () => string = newId): { phases: Phase[]; tasks: { title: string; phaseName: string; dueDate: string | null }[] } {
  const total = tpl.reduce((s, p) => s + p.percent, 0) || 1, span = start && end && end >= start ? dayDiff(end, start) : null; let cum = 0;
  const phases: Phase[] = [], tasks: { title: string; phaseName: string; dueDate: string | null }[] = [];
  for (const p of tpl) {
    cum += p.percent; const due = start && span !== null ? addDays(start, Math.round((span * cum) / total)) : null;
    phases.push({ id: genId(), name: p.name, dueDate: due, status: 'todo' });
    for (const t of p.tasks) tasks.push({ title: t, phaseName: p.name, dueDate: due });
  }
  return { phases, tasks };
}
