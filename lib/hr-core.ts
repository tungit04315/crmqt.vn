// Hồ sơ nhân sự — HÀM THUẦN: kiểm tra dữ liệu, che số nhạy cảm, quyền xem/sửa. Quyền thật được kiểm tra lại ở máy chủ.
import { BANKS, cleanAccount } from './vietqr-core';

export const WORK_STATUS = ['probation', 'working', 'leave', 'resigned'] as const;
export type WorkStatus = (typeof WORK_STATUS)[number];
export const WORK_STATUS_LABEL: Record<WorkStatus, string> = { probation: 'Thử việc', working: 'Đang làm việc', leave: 'Nghỉ dài hạn', resigned: 'Đã nghỉ việc' };
export const KINDS = ['staff', 'collaborator'] as const;
export type EmpKind = (typeof KINDS)[number];
export const KIND_LABEL: Record<EmpKind, string> = { staff: 'Nhân viên', collaborator: 'Cộng tác viên' };
export const CONTRACT_TYPES = ['probation', 'fixed', 'indefinite', 'seasonal', 'collab'] as const;
export const CONTRACT_TYPE_LABEL: Record<string, string> = { probation: 'Thử việc', fixed: 'Có thời hạn', indefinite: 'Không thời hạn', seasonal: 'Thời vụ', collab: 'Cộng tác' };
export const GENDERS = ['male', 'female', 'other'] as const;
export const GENDER_LABEL: Record<string, string> = { male: 'Nam', female: 'Nữ', other: 'Khác' };

/** Toàn quyền: xem + sửa mọi trường kể cả ngân hàng / CCCD. */
export const hrFull = (role: string) => role === 'super_admin' || role === 'director';
/** Kế toán: xem hồ sơ & ngân hàng để chi lương (không sửa hồ sơ). */
export const hrFinance = (role: string) => hrFull(role) || role === 'accountant';
export type HrScope = 'full' | 'finance' | 'dept' | 'self';
export const hrScope = (role: string): HrScope => (hrFull(role) ? 'full' : role === 'accountant' ? 'finance' : role === 'manager' ? 'dept' : 'self');

/** Che số: giữ 4 số cuối. */
export const maskNumber = (last4: string | null | undefined) => (last4 ? `••••${last4}` : '');
export const last4 = (s: string) => s.slice(-4);

type R<T> = { ok: true; value: T } | { ok: false; error: string };
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (s: string) => DATE.test(s) && !Number.isNaN(Date.parse(s));
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^[0-9+().\s-]{8,20}$/;

export interface EmployeeInput {
  fullName: string; kind: EmpKind; uid: string | null; gender: string | null; dob: string | null; phone: string | null; personalEmail: string | null; address: string | null;
  emergencyName: string | null; emergencyPhone: string | null; departmentId: string | null; title: string | null; startDate: string | null; endDate: string | null;
  contractType: string | null; workStatus: WorkStatus; taxCode: string | null; insuranceNo: string | null;
  bankBin: string | null; accountHolder: string | null;
  /** Số tài khoản / CCCD gửi lên dạng rõ; undefined = không đổi, '' = xóa. */
  account?: string; cccd?: string;
}
const opt = (v: unknown) => str(v) || null;

/** `partial` = cập nhật: chỉ kiểm tra các khóa có mặt. */
export function parseEmployee(raw: unknown, partial = false): R<Partial<EmployeeInput>> {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, has = (k: string) => !partial || k in b, o: Partial<EmployeeInput> = {};
  if (has('fullName')) { const n = str(b.fullName); if (n.length < 2 || n.length > 80) return { ok: false, error: 'Họ tên phải từ 2 đến 80 ký tự.' }; o.fullName = n; }
  if (has('kind')) { const k = str(b.kind) || 'staff'; if (!(KINDS as readonly string[]).includes(k)) return { ok: false, error: 'Loại hồ sơ không hợp lệ.' }; o.kind = k as EmpKind; }
  if (has('uid')) o.uid = opt(b.uid);
  if (has('gender')) { const g = str(b.gender); if (g && !(GENDERS as readonly string[]).includes(g)) return { ok: false, error: 'Giới tính không hợp lệ.' }; o.gender = g || null; }
  for (const k of ['dob', 'startDate', 'endDate'] as const) if (has(k)) { const d = str(b[k]); if (d && !validDate(d)) return { ok: false, error: 'Ngày không hợp lệ (định dạng năm-tháng-ngày).' }; o[k] = d || null; }
  for (const k of ['phone', 'emergencyPhone'] as const) if (has(k)) { const p = str(b[k]); if (p && !PHONE.test(p)) return { ok: false, error: 'Số điện thoại không hợp lệ.' }; o[k] = p || null; }
  if (has('personalEmail')) { const e = str(b.personalEmail).toLowerCase(); if (e && (!EMAIL.test(e) || e.length > 120)) return { ok: false, error: 'Email cá nhân không hợp lệ.' }; o.personalEmail = e || null; }
  for (const [k, max] of [['address', 200], ['emergencyName', 80], ['title', 80], ['accountHolder', 80]] as const) if (has(k)) { const s = str(b[k]); if (s.length > max) return { ok: false, error: `Trường "${k}" tối đa ${max} ký tự.` }; o[k] = s || null; }
  if (has('departmentId')) o.departmentId = opt(b.departmentId);
  if (has('contractType')) { const t = str(b.contractType); if (t && !(CONTRACT_TYPES as readonly string[]).includes(t)) return { ok: false, error: 'Loại hợp đồng lao động không hợp lệ.' }; o.contractType = t || null; }
  if (has('workStatus')) { const s = str(b.workStatus) || 'working'; if (!(WORK_STATUS as readonly string[]).includes(s)) return { ok: false, error: 'Trạng thái làm việc không hợp lệ.' }; o.workStatus = s as WorkStatus; }
  if (has('taxCode')) { const t = str(b.taxCode); if (t && !/^[0-9-]{10,14}$/.test(t)) return { ok: false, error: 'Mã số thuế cá nhân gồm 10–13 chữ số.' }; o.taxCode = t || null; }
  if (has('insuranceNo')) { const t = str(b.insuranceNo); if (t && !/^[0-9A-Za-z]{8,15}$/.test(t)) return { ok: false, error: 'Số sổ BHXH không hợp lệ.' }; o.insuranceNo = t || null; }
  if (has('bankBin')) { const bin = str(b.bankBin); if (bin && !BANKS.some(x => x.bin === bin)) return { ok: false, error: 'Ngân hàng không hợp lệ.' }; o.bankBin = bin || null; }
  if ('account' in b) { const a = cleanAccount(str(b.account)); if (a && !/^[0-9A-Za-z]{6,24}$/.test(a)) return { ok: false, error: 'Số tài khoản không hợp lệ (6–24 ký tự).' }; o.account = a; }
  if ('cccd' in b) { const a = str(b.cccd).replace(/\s/g, ''); if (a && !/^[0-9]{9}$|^[0-9]{12}$/.test(a)) return { ok: false, error: 'CCCD/CMND gồm 9 hoặc 12 chữ số.' }; o.cccd = a; }
  return { ok: true, value: o };
}
