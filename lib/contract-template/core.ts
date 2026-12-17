// Mẫu hợp đồng tùy chỉnh: định nghĩa mẫu (trường nhập, điều khoản có biến {{...}}, lịch thanh toán), kiểm tra dữ liệu, thay biến. Hàm thuần, dùng chung cho giao diện và máy chủ.
// Hợp đồng tạo từ mẫu LƯU KÈM BẢN CHỤP mẫu lúc tạo (snapshot): sửa mẫu sau này không làm đổi hợp đồng đã tạo.
import { addDays, addMonths, toShortDate, toVietnameseLongDate } from '../contract-doc/dates';
import { initialsOf, MAX_MONEY } from '../contract-doc/model';
import { MAX_INSTALLMENTS, paymentLines, parseInstallments, seoSchedule } from '../contract-doc/payment';
import { formatVnd } from '../contract-doc/tick-model';
import type { PartyA, PartyB, PaymentInstallment } from '../contract-doc/types';
import { soTienBangChu } from '../contract-doc/words';

type R<T> = { ok: true; value: T } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

export type FieldType = 'text' | 'textarea' | 'number' | 'money' | 'percent' | 'date' | 'select';
export const FIELD_TYPE_LABEL: Record<FieldType, string> = { text: 'Chữ ngắn', textarea: 'Chữ dài', number: 'Số', money: 'Số tiền (VND)', percent: 'Phần trăm', date: 'Ngày', select: 'Danh sách chọn' };
export interface TplField { key: string; label: string; type: FieldType; required: boolean; options: string[]; defaultValue: string; hint: string }
export interface TplSection { title: string; body: string; appendix: boolean }
export interface ContractTemplate {
  name: string; code: string; docTitle: string; description: string;
  /** Các dòng "Căn cứ…" (in nghiêng) dưới tiêu đề, mỗi dòng một đoạn. */
  preamble: string; /** Câu dẫn trước các Điều, ví dụ "Hai bên thống nhất ký kết hợp đồng với các điều khoản sau:" */ intro: string;
  fields: TplField[]; valueKey: string; endKey: string;
  payment: { enabled: boolean; installments: PaymentInstallment[] };
  sections: TplSection[];
}
/** Mẫu đã lưu (có thêm thông tin quản lý). */
export interface StoredTemplate extends ContractTemplate { id: string; version: number; status: 'active' | 'archived'; updatedAt: string; updatedByName: string }

export const MAX_FIELDS = 40, MAX_SECTIONS = 60, MAX_BODY = 12000;
const KEY_RE = /^[a-z][a-z0-9_]{0,29}$/;
export const RESERVED_VARS = ['so_hop_dong', 'ngay_ky', 'ngay_ky_ngan', 'noi_ky', 'gia_tri', 'gia_tri_chu', 'lich_thanh_toan',
  'ben_a.ten', 'ben_a.mst', 'ben_a.dia_chi', 'ben_a.nguoi_dai_dien', 'ben_a.chuc_vu', 'ben_a.dien_thoai', 'ben_a.email',
  'ben_b.ten', 'ben_b.mst', 'ben_b.dia_chi', 'ben_b.nguoi_dai_dien', 'ben_b.chuc_vu', 'ben_b.dien_thoai', 'ben_b.email', 'ben_b.so_tai_khoan', 'ben_b.ngan_hang'] as const;
export const VAR_LABEL: Record<string, string> = {
  so_hop_dong: 'Số hợp đồng', ngay_ky: 'Ngày ký (ngày … tháng … năm …)', ngay_ky_ngan: 'Ngày ký (dd/mm/yyyy)', noi_ky: 'Nơi ký', gia_tri: 'Giá trị hợp đồng (số)', gia_tri_chu: 'Giá trị hợp đồng (bằng chữ)', lich_thanh_toan: 'Các đợt thanh toán (tự sinh)',
  'ben_a.ten': 'Bên A: tên', 'ben_a.mst': 'Bên A: MST/CCCD', 'ben_a.dia_chi': 'Bên A: địa chỉ', 'ben_a.nguoi_dai_dien': 'Bên A: người đại diện', 'ben_a.chuc_vu': 'Bên A: chức vụ', 'ben_a.dien_thoai': 'Bên A: điện thoại', 'ben_a.email': 'Bên A: email',
  'ben_b.ten': 'Bên B: tên', 'ben_b.mst': 'Bên B: MST/CCCD', 'ben_b.dia_chi': 'Bên B: địa chỉ', 'ben_b.nguoi_dai_dien': 'Bên B: người đại diện', 'ben_b.chuc_vu': 'Bên B: chức vụ', 'ben_b.dien_thoai': 'Bên B: điện thoại', 'ben_b.email': 'Bên B: email', 'ben_b.so_tai_khoan': 'Bên B: số tài khoản', 'ben_b.ngan_hang': 'Bên B: ngân hàng',
};
const VAR_RE = /\{\{\s*([a-z][a-z0-9_.]*)\s*\}\}/g;
/** Tên biến "_chu" (bằng chữ) của trường tiền: {{key_chu}} */
const wordsKey = (k: string) => `${k}_chu`;

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const raw = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').slice(0, max) : '');
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Danh sách biến dùng được trong mẫu: biến hệ thống + trường nhập (+ "_chu" cho trường tiền). */
export function availableVars(fields: readonly Pick<TplField, 'key' | 'type'>[]): string[] {
  return [...RESERVED_VARS, ...fields.flatMap(f => (f.type === 'money' ? [f.key, wordsKey(f.key)] : [f.key]))];
}
export const varsIn = (text: string): string[] => [...text.matchAll(VAR_RE)].map(m => m[1]);

/** Kiểm tra mẫu do người dùng soạn (máy chủ luôn gọi lại). Trả về mẫu đã chuẩn hóa. */
export function parseTemplate(rawIn: unknown): R<ContractTemplate> {
  const b = obj(rawIn);
  const name = str(b.name, 100), code = str(b.code, 20).toUpperCase().replace(/\s+/g, ''), docTitle = str(b.docTitle, 150), description = str(b.description, 300);
  if (!name) return fail('Vui lòng nhập tên mẫu hợp đồng.');
  if (!/^[A-Z0-9Đ][A-Z0-9Đ-]{1,19}$/.test(code)) return fail('Mã loại dùng chữ in hoa, số và dấu gạch ngang (2–20 ký tự), ví dụ HĐDV-LOGO.');
  if (!docTitle) return fail('Vui lòng nhập tiêu đề in trên hợp đồng (ví dụ HỢP ĐỒNG THIẾT KẾ LOGO).');
  const fieldsIn = Array.isArray(b.fields) ? b.fields : [];
  if (fieldsIn.length > MAX_FIELDS) return fail(`Tối đa ${MAX_FIELDS} trường nhập.`);
  const fields: TplField[] = [], seen = new Set<string>();
  for (let i = 0; i < fieldsIn.length; i++) {
    const f = obj(fieldsIn[i]), key = str(f.key, 30), label = str(f.label, 100), type = f.type as FieldType;
    if (!KEY_RE.test(key)) return fail(`Trường ${i + 1}: mã trường phải là chữ thường không dấu, số hoặc gạch dưới, bắt đầu bằng chữ (ví dụ so_trang).`);
    if ((RESERVED_VARS as readonly string[]).includes(key) || key.endsWith('_chu')) return fail(`Trường “${key}”: mã này đã được hệ thống dùng, hãy đổi mã khác.`);
    if (seen.has(key)) return fail(`Mã trường “${key}” bị trùng.`); seen.add(key);
    if (!label) return fail(`Trường “${key}”: vui lòng nhập nhãn hiển thị.`);
    if (!(type in FIELD_TYPE_LABEL)) return fail(`Trường “${key}”: kiểu dữ liệu không hợp lệ.`);
    const options = type === 'select' ? (Array.isArray(f.options) ? f.options : []).map(o => str(o, 100)).filter(Boolean).slice(0, 30) : [];
    if (type === 'select' && options.length < 2) return fail(`Trường “${key}”: danh sách chọn cần ít nhất 2 lựa chọn.`);
    fields.push({ key, label, type, required: f.required !== false, options, defaultValue: str(f.defaultValue, 500), hint: str(f.hint, 200) });
  }
  const valueKey = str(b.valueKey, 30), endKey = str(b.endKey, 30);
  const vf = fields.find(f => f.key === valueKey);
  if (!vf || vf.type !== 'money') return fail('Hãy chọn một trường kiểu “Số tiền” làm giá trị hợp đồng (dùng cho công nợ, hoa hồng, báo cáo).');
  if (!vf.required) vf.required = true;
  if (endKey && fields.find(f => f.key === endKey)?.type !== 'date') return fail('Trường “ngày kết thúc” phải là trường kiểu Ngày (hoặc để trống).');
  const pay = obj(b.payment), enabled = pay.enabled !== false;
  let installments: PaymentInstallment[] = [];
  if (enabled) { const p = parseInstallments(pay.installments ?? [{ percent: 100, condition: 'ngay sau khi ký Hợp đồng' }]); if (!p.ok) return fail(p.error); installments = p.value; }
  const sectionsIn = Array.isArray(b.sections) ? b.sections : [];
  if (!sectionsIn.length) return fail('Cần ít nhất 1 Điều khoản.');
  if (sectionsIn.length > MAX_SECTIONS) return fail(`Tối đa ${MAX_SECTIONS} Điều/Phụ lục.`);
  const sections: TplSection[] = sectionsIn.map(x => { const s = obj(x); return { title: str(s.title, 200), body: raw(s.body, MAX_BODY).replace(/[ \t]+$/gm, '').trim(), appendix: s.appendix === true }; });
  const preamble = raw(b.preamble, 3000).trim(), intro = str(b.intro, 300);
  const ok = new Set(availableVars(fields)), where: [string, string][] = [['Phần “Căn cứ”', preamble], ['Câu dẫn', intro], ...sections.flatMap((s, i): [string, string][] => [[`Tiêu đề Điều ${i + 1}`, s.title], [`Nội dung Điều ${i + 1}`, s.body]])];
  for (let i = 0; i < sections.length; i++) if (!sections[i].title) return fail(`Điều ${i + 1}: vui lòng nhập tiêu đề.`);
  for (const [label, text] of where) for (const v of varsIn(text)) if (!ok.has(v)) return fail(`${label}: biến {{${v}}} không tồn tại. Kiểm tra lại mã trường hoặc chọn biến trong danh sách.`);
  if (!enabled && sections.some(s => s.body.includes('{{lich_thanh_toan}}'))) return fail('Mẫu dùng {{lich_thanh_toan}} nhưng đã tắt phần thanh toán theo đợt.');
  return { ok: true, value: { name, code, docTitle, description, preamble, intro, fields, valueKey, endKey, payment: { enabled, installments }, sections } };
}

/** Tóm tắt thay đổi giữa hai phiên bản mẫu (cho nhật ký). */
export function templateChanges(a: ContractTemplate, b: ContractTemplate): string[] {
  const out: string[] = [], simple: [keyof ContractTemplate, string][] = [['name', 'Tên mẫu'], ['code', 'Mã loại'], ['docTitle', 'Tiêu đề hợp đồng'], ['description', 'Mô tả'], ['preamble', 'Phần “Căn cứ”'], ['intro', 'Câu dẫn'], ['valueKey', 'Trường giá trị'], ['endKey', 'Trường ngày kết thúc']];
  for (const [k, l] of simple) if (a[k] !== b[k]) out.push(`Đổi ${l}`);
  const fa = new Map(a.fields.map(f => [f.key, f])), fb = new Map(b.fields.map(f => [f.key, f]));
  for (const [k, f] of fb) { const o = fa.get(k); if (!o) out.push(`Thêm trường “${f.label}”`); else if (JSON.stringify(o) !== JSON.stringify(f)) out.push(`Sửa trường “${f.label}”`); }
  for (const [k, f] of fa) if (!fb.has(k)) out.push(`Xóa trường “${f.label}”`);
  if (JSON.stringify(a.payment) !== JSON.stringify(b.payment)) out.push('Sửa phần thanh toán');
  const sa = new Map(a.sections.map(s => [s.title, s])), sb = new Map(b.sections.map(s => [s.title, s]));
  for (const [k, s] of sb) { const o = sa.get(k); if (!o) out.push(`Thêm “${s.title}”`); else if (o.body !== s.body || o.appendix !== s.appendix) out.push(`Sửa nội dung “${s.title}”`); }
  for (const k of sa.keys()) if (!sb.has(k)) out.push(`Xóa “${k}”`);
  if (!out.length && JSON.stringify(a.sections.map(s => s.title)) !== JSON.stringify(b.sections.map(s => s.title))) out.push('Đổi thứ tự điều khoản');
  return out.length ? out : ['Lưu lại (không đổi nội dung)'];
}

// ---------------- Dữ liệu hợp đồng tạo từ mẫu ----------------
export interface CustomDoc {
  kind: 'custom'; templateId: string; templateVersion: number; template: ContractTemplate;
  contractNumber: string; signDate: string; signPlace?: string; partyA: PartyA; partyB: PartyB;
  /** Giá trị đã chuẩn hóa theo kiểu trường (số là number, còn lại là chuỗi). */
  values: Record<string, string | number>; installments?: PaymentInstallment[];
}
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const numOf = (v: unknown) => { const n = typeof v === 'string' ? Number(v.replace(/[.\s]/g, '').replace(',', '.')) : v; return typeof n === 'number' && Number.isFinite(n) ? n : NaN; };

function partyA(v: unknown): R<PartyA> {
  const a = obj(v), p: PartyA = { companyName: str(a.companyName, 200), taxCode: str(a.taxCode, 30), address: str(a.address, 300), representativeTitle: str(a.representativeTitle, 20) || 'Ông', representativeName: str(a.representativeName, 100),
    representativePosition: str(a.representativePosition, 100), phone: str(a.phone, 30), email: str(a.email, 200) };
  if ([p.companyName, p.taxCode, p.address, p.representativeName, p.representativePosition, p.phone].some(x => !x)) return fail('Vui lòng điền đầy đủ thông tin Bên A.');
  if (p.email && !EMAIL.test(p.email)) return fail('Email Bên A không đúng định dạng.');
  return { ok: true, value: p };
}
function partyB(v: unknown): R<PartyB> {
  const b = obj(v), p: PartyB = { companyName: str(b.companyName, 200), taxCode: str(b.taxCode, 30), address: str(b.address, 300), representativeTitle: str(b.representativeTitle, 20) || 'Ông', representativeName: str(b.representativeName, 100),
    representativePosition: str(b.representativePosition, 100), hotline: str(b.hotline, 30), email: str(b.email, 200), bankAccount: str(b.bankAccount, 50), bankName: str(b.bankName, 100), bankHolder: str(b.bankHolder, 100) };
  if ([p.companyName, p.taxCode, p.address, p.representativeName, p.representativePosition].some(x => !x)) return fail('Vui lòng điền đầy đủ thông tin Bên B.');
  if (p.email && !EMAIL.test(p.email)) return fail('Email Bên B không đúng định dạng.');
  return { ok: true, value: p };
}

export interface ParsedCustom { data: CustomDoc; value: number; startDate: string; endDate: string; title: string }
/** Kiểm tra dữ liệu nhập theo MẪU (template là bản đã lưu/đã chụp). */
export function parseCustomContract(tpl: ContractTemplate, ref: { id: string; version: number }, rawIn: unknown): (R<ParsedCustom> & { field?: string }) {
  const b = obj(rawIn), contractNumber = str(b.contractNumber, 100), signDate = b.signDate, signPlace = str(b.signPlace, 100);
  if (!contractNumber) return fail('Vui lòng nhập số hợp đồng.');
  if (/\.{2,}|…/.test(contractNumber) || /\/\s*$/.test(contractNumber)) return fail('Số hợp đồng chưa hoàn chỉnh (còn dấu “....”). Bấm “Gợi ý lại” hoặc nhập số thứ tự.');
  if (!isDate(signDate)) return fail('Vui lòng chọn ngày ký hợp đồng.');
  const pa = partyA(b.partyA); if (!pa.ok) return pa; const pb = partyB(b.partyB); if (!pb.ok) return pb;
  const vin = obj(b.values), values: Record<string, string | number> = {};
  for (const f of tpl.fields) {
    const v = vin[f.key], miss = (m = `Vui lòng nhập “${f.label}”.`) => ({ ...fail(m), field: f.key });
    const empty = v === undefined || v === null || (typeof v === 'string' && !v.trim());
    if (empty) { if (f.required) return miss(); values[f.key] = f.type === 'money' || f.type === 'number' || f.type === 'percent' ? '' : ''; continue; }
    if (f.type === 'text') values[f.key] = str(v, 300);
    else if (f.type === 'textarea') values[f.key] = raw(v, 3000).trim();
    else if (f.type === 'select') { const s = str(v, 100); if (!f.options.includes(s)) return miss(`“${f.label}”: lựa chọn không hợp lệ.`); values[f.key] = s; }
    else if (f.type === 'date') { if (!isDate(v)) return miss(`“${f.label}”: ngày không hợp lệ.`); values[f.key] = v; }
    else if (f.type === 'money') { const n = numOf(v); if (!Number.isSafeInteger(n) || n < 0 || n > MAX_MONEY || (f.key === tpl.valueKey && n <= 0)) return miss(`“${f.label}”: số tiền không hợp lệ.`); values[f.key] = n; }
    else if (f.type === 'percent') { const n = numOf(v); if (!(n >= 0 && n <= 100)) return miss(`“${f.label}”: phần trăm phải từ 0 đến 100.`); values[f.key] = n; }
    else { const n = numOf(v); if (!Number.isFinite(n) || Math.abs(n) > 1e12) return miss(`“${f.label}”: số không hợp lệ.`); values[f.key] = n; }
  }
  const value = Number(values[tpl.valueKey]) || 0;
  let installments: PaymentInstallment[] | undefined;
  if (tpl.payment.enabled) { const p = parseInstallments(b.installments ?? tpl.payment.installments); if (!p.ok) return fail(p.error); installments = p.value; }
  const end = tpl.endKey && typeof values[tpl.endKey] === 'string' && values[tpl.endKey] ? String(values[tpl.endKey]) : addMonths(signDate, 12);
  if (end < signDate) return fail('Ngày kết thúc không được trước ngày ký hợp đồng.');
  const data: CustomDoc = { kind: 'custom', templateId: ref.id, templateVersion: ref.version, template: tpl, contractNumber, signDate, signPlace: signPlace || undefined, partyA: pa.value, partyB: pb.value, values, installments };
  return { ok: true, value: { data, value, startDate: signDate, endDate: end, title: `${tpl.name} – ${pa.value.companyName}` } };
}

// ---------------- Thay biến ----------------
const BLANK = '………';
export function varMap(d: Pick<CustomDoc, 'template' | 'contractNumber' | 'signDate' | 'signPlace' | 'partyA' | 'partyB' | 'values' | 'installments'>): Record<string, string> {
  const t = d.template, m: Record<string, string> = {}, a = d.partyA, b = d.partyB, val = Number(d.values[t.valueKey]) || 0;
  Object.assign(m, { so_hop_dong: d.contractNumber, ngay_ky: toVietnameseLongDate(d.signDate), ngay_ky_ngan: toShortDate(d.signDate), noi_ky: d.signPlace ?? '', gia_tri: formatVnd(val), gia_tri_chu: soTienBangChu(val),
    'ben_a.ten': a.companyName, 'ben_a.mst': a.taxCode, 'ben_a.dia_chi': a.address, 'ben_a.nguoi_dai_dien': `${a.representativeTitle} ${a.representativeName}`.trim(), 'ben_a.chuc_vu': a.representativePosition, 'ben_a.dien_thoai': a.phone, 'ben_a.email': a.email,
    'ben_b.ten': b.companyName, 'ben_b.mst': b.taxCode, 'ben_b.dia_chi': b.address, 'ben_b.nguoi_dai_dien': `${b.representativeTitle} ${b.representativeName}`.trim(), 'ben_b.chuc_vu': b.representativePosition, 'ben_b.dien_thoai': b.hotline, 'ben_b.email': b.email, 'ben_b.so_tai_khoan': b.bankAccount, 'ben_b.ngan_hang': b.bankName });
  for (const f of t.fields) {
    const v = d.values[f.key]; if (v === undefined || v === '') { m[f.key] = ''; if (f.type === 'money') m[wordsKey(f.key)] = ''; continue; }
    m[f.key] = f.type === 'money' ? formatVnd(v) : f.type === 'percent' ? `${String(v).replace('.', ',')}%` : f.type === 'date' ? toShortDate(String(v)) : f.type === 'number' ? String(v).replace('.', ',') : String(v);
    if (f.type === 'money') m[wordsKey(f.key)] = soTienBangChu(v);
  }
  return m;
}
export const scheduleLines = (d: Pick<CustomDoc, 'template' | 'values' | 'installments'>): string[] =>
  d.template.payment.enabled && d.installments?.length ? paymentLines(seoSchedule(Number(d.values[d.template.valueKey]) || 0, d.installments), formatVnd) : [];
/** Thay biến trong một đoạn; biến rỗng hiện “………” để người ký dễ nhận ra chỗ còn thiếu. */
export const fill = (text: string, m: Record<string, string>) => text.replace(VAR_RE, (_, k: string) => m[k] || BLANK);

export type Line = { kind: 'p' | 'bullet' | 'num' | 'letter' | 'sub'; label?: string; text: string };
/** Tách nội dung Điều thành các dòng đã định dạng: "- " gạch đầu dòng, "1. " số, "a. " chữ, "## " tiêu đề nhỏ; {{lich_thanh_toan}} đứng riêng một dòng sẽ bung thành các đợt. */
export function bodyLines(body: string, d: Parameters<typeof varMap>[0]): Line[] {
  const m = varMap(d), out: Line[] = [];
  for (const rawLine of body.split('\n')) {
    const line = rawLine.trim(); if (!line) continue;
    if (/^\{\{\s*lich_thanh_toan\s*\}\}$/.test(line)) { for (const t of scheduleLines(d)) out.push({ kind: 'bullet', text: t }); continue; }
    let x: RegExpExecArray | null;
    if ((x = /^##\s+(.*)$/.exec(line))) out.push({ kind: 'sub', text: fill(x[1], m) });
    else if ((x = /^[-•]\s+(.*)$/.exec(line))) out.push({ kind: 'bullet', text: fill(x[1], m) });
    else if ((x = /^(\d{1,2})[.)]\s+(.*)$/.exec(line))) out.push({ kind: 'num', label: `${x[1]}.`, text: fill(x[2], m) });
    else if ((x = /^([a-zđ])[.)]\s+(.*)$/.exec(line))) out.push({ kind: 'letter', label: `${x[1]}.`, text: fill(x[2], m) });
    else out.push({ kind: 'p', text: fill(line, m) });
  }
  return out;
}

/** Dữ liệu mẫu để xem thử khi đang soạn mẫu (chưa có hợp đồng thật). */
export function sampleDoc(t: ContractTemplate): CustomDoc {
  const values: Record<string, string | number> = {};
  for (const f of t.fields) values[f.key] = f.defaultValue ? (f.type === 'money' || f.type === 'number' || f.type === 'percent' ? Number(f.defaultValue) || 0 : f.defaultValue)
    : f.type === 'money' ? 10_000_000 : f.type === 'number' ? 1 : f.type === 'percent' ? 10 : f.type === 'date' ? '2026-01-15' : f.type === 'select' ? f.options[0] : `(${f.label})`;
  const A: PartyA = { companyName: 'CÔNG TY KHÁCH HÀNG MẪU', taxCode: '0312345678', address: '123 Đường Mẫu, Quận 1, TP. Hồ Chí Minh', representativeTitle: 'Ông', representativeName: 'Nguyễn Văn A', representativePosition: 'Giám đốc', phone: '0901234567', email: 'khach@example.com' };
  const B: PartyB = { companyName: 'CÔNG TY CỦA BẠN', taxCode: '0300000000', address: '1 Đường Công Ty, TP. Hồ Chí Minh', representativeTitle: 'Ông', representativeName: 'Trần Văn B', representativePosition: 'Giám đốc', hotline: '0900000000', email: 'info@example.com', bankAccount: '0123456789', bankName: 'Ngân hàng Mẫu', bankHolder: 'CÔNG TY CỦA BẠN' };
  return { kind: 'custom', templateId: 'preview', templateVersion: 0, template: t, contractNumber: '150126NVA/' + t.code + '/12345', signDate: '2026-01-15', signPlace: 'TP. Hồ Chí Minh', partyA: A, partyB: B, values, installments: t.payment.enabled ? t.payment.installments : undefined };
}
export const customEndDate = (d: CustomDoc) => (d.template.endKey && d.values[d.template.endKey] ? String(d.values[d.template.endKey]) : addMonths(d.signDate, 12));
export { addDays, MAX_INSTALLMENTS, initialsOf };
