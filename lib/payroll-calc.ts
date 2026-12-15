// Tính bảng lương — HÀM THUẦN. Mọi số liệu đến từ hồ sơ lương / cấu hình / chấm công do người dùng nhập.
import { proratedSalary } from './payroll-core';

export interface RatePoint { from: string; amount: number }
export interface RecurItem { kind: 'allowance' | 'deduction'; name: string; amount: number }
export interface SalaryProfile { payBasis: 'attendance' | 'fixed'; rates: RatePoint[]; items: RecurItem[] }
export interface Adjustment { type: 'bonus' | 'deduction'; name: string; amount: number }
export interface LineCalc { base: number; standardDays: number; workedDays: number; baseSalary: number; allowances: { name: string; amount: number }[]; deductionsRecurring: { name: string; amount: number }[]; adjustments: Adjustment[]; commission: number;
  allowanceTotal: number; bonusTotal: number; deductionTotal: number; gross: number; net: number }

export const PERIOD_STATUS = ['calculated', 'pending_approval', 'approved', 'paid'] as const;
export type PeriodStatus = (typeof PERIOD_STATUS)[number];
export const PERIOD_LABEL: Record<PeriodStatus, string> = { calculated: 'Đã tính (nháp)', pending_approval: 'Chờ Giám đốc duyệt', approved: 'Đã duyệt', paid: 'Đã chi' };
/** Kỳ còn cho phép tính lại / sửa dòng. */
export const periodEditable = (s: string) => s === 'calculated';

/** Lương cơ bản áp dụng cho tháng = mức có ngày hiệu lực gần nhất không sau ngày cuối tháng. */
export function baseFor(rates: RatePoint[], month: string): number {
  const [y, m] = month.split('-').map(Number), end = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  let best: RatePoint | null = null;
  for (const r of rates) if (r.from <= end && (!best || r.from > best.from)) best = r;
  return best?.amount ?? 0;
}
export function computeLine(p: { profile: SalaryProfile | null; month: string; standardDays: number; workedDays: number; adjustments: Adjustment[]; commission?: number }): LineCalc {
  const pr = p.profile, base = pr ? baseFor(pr.rates, p.month) : 0, fixed = pr?.payBasis === 'fixed';
  const baseSalary = fixed ? base : proratedSalary(base, p.standardDays, Math.min(p.workedDays, p.standardDays));
  const allowances = (pr?.items ?? []).filter(i => i.kind === 'allowance').map(i => ({ name: i.name, amount: i.amount })), recurring = (pr?.items ?? []).filter(i => i.kind === 'deduction').map(i => ({ name: i.name, amount: i.amount }));
  const sum = (a: { amount: number }[]) => a.reduce((s, x) => s + x.amount, 0);
  const allowanceTotal = sum(allowances), bonusTotal = sum(p.adjustments.filter(a => a.type === 'bonus')), commission = Math.round(p.commission ?? 0);
  const deductionTotal = sum(recurring) + sum(p.adjustments.filter(a => a.type === 'deduction')), gross = baseSalary + allowanceTotal + bonusTotal + commission;
  return { base, standardDays: p.standardDays, workedDays: p.workedDays, baseSalary, allowances, deductionsRecurring: recurring, adjustments: p.adjustments, commission, allowanceTotal, bonusTotal, deductionTotal, gross, net: Math.max(0, gross - deductionTotal) };
}
type R<T> = { ok: true; value: T } | { ok: false; error: string };
const money = (v: unknown) => { const n = typeof v === 'number' ? v : Number(v); return Number.isFinite(n) && n >= 0 && n <= 1e11 ? Math.round(n) : NaN; };
const DATE = /^\d{4}-\d{2}-\d{2}$/;
export function parseProfile(raw: unknown): R<SalaryProfile> {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const payBasis = b.payBasis === 'fixed' ? 'fixed' : 'attendance';
  if (!Array.isArray(b.rates) || b.rates.length > 60) return { ok: false, error: 'Danh sách mức lương không hợp lệ.' };
  const rates: RatePoint[] = [];
  for (const r of b.rates as Record<string, unknown>[]) { const amount = money(r?.amount), from = String(r?.from ?? ''); if (!DATE.test(from) || Number.isNaN(Date.parse(from)) || Number.isNaN(amount)) return { ok: false, error: 'Mỗi mức lương cần ngày hiệu lực và số tiền hợp lệ.' }; rates.push({ from, amount }); }
  if (new Set(rates.map(r => r.from)).size !== rates.length) return { ok: false, error: 'Hai mức lương không được trùng ngày hiệu lực.' };
  const items: RecurItem[] = [];
  if (!Array.isArray(b.items) || b.items.length > 40) return { ok: false, error: 'Danh sách khoản cố định không hợp lệ.' };
  for (const i of b.items as Record<string, unknown>[]) { const name = String(i?.name ?? '').trim(), amount = money(i?.amount), kind = i?.kind === 'deduction' ? 'deduction' : 'allowance'; if (!name || name.length > 60 || Number.isNaN(amount)) return { ok: false, error: 'Mỗi khoản cố định cần tên (≤ 60 ký tự) và số tiền hợp lệ.' }; items.push({ kind, name, amount }); }
  return { ok: true, value: { payBasis, rates: rates.sort((a, b) => a.from.localeCompare(b.from)), items } };
}
export function parseAdjustments(raw: unknown): R<Adjustment[]> {
  if (!Array.isArray(raw) || raw.length > 40) return { ok: false, error: 'Danh sách thưởng / khấu trừ không hợp lệ.' };
  const out: Adjustment[] = [];
  for (const i of raw as Record<string, unknown>[]) { const name = String(i?.name ?? '').trim(), amount = money(i?.amount); if (!name || name.length > 60 || Number.isNaN(amount) || (i?.type !== 'bonus' && i?.type !== 'deduction')) return { ok: false, error: 'Mỗi khoản cần loại, tên (≤ 60 ký tự) và số tiền hợp lệ.' }; out.push({ type: i.type, name, amount }); }
  return { ok: true, value: out };
}
export const parseMonthKey = (m: unknown) => (typeof m === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : null);
