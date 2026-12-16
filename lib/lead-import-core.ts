// Nhập / xuất Lead số lượng lớn — HÀM THUẦN: đọc CSV, nhận diện cột, chuẩn hóa SĐT / email, kiểm tra từng dòng.
import { fold } from './search-core';

export const MAX_ROWS = 5000, BATCH = 100, MAX_FILE_BYTES = 5_000_000;
export interface LeadRow { name: string; contactName: string; phone: string; email: string; website: string; industry: string; need: string; interest: string; source: string; note: string; ownerEmail: string }
export const COLUMNS: { key: keyof LeadRow; label: string; aliases: string[] }[] = [
  { key: 'name', label: 'Tên khách hàng / doanh nghiệp', aliases: ['ten', 'ten khach hang', 'khach hang', 'doanh nghiep', 'cong ty', 'name', 'company'] },
  { key: 'contactName', label: 'Người liên hệ', aliases: ['nguoi lien he', 'lien he', 'contact', 'contact name'] },
  { key: 'phone', label: 'Số điện thoại', aliases: ['so dien thoai', 'dien thoai', 'sdt', 'phone', 'mobile', 'tel'] },
  { key: 'email', label: 'Email', aliases: ['email', 'e-mail', 'mail', 'thu dien tu'] },
  { key: 'website', label: 'Website', aliases: ['website', 'web', 'trang web'] },
  { key: 'industry', label: 'Ngành nghề', aliases: ['nganh nghe', 'nganh', 'industry', 'linh vuc'] },
  { key: 'need', label: 'Nhu cầu', aliases: ['nhu cau', 'need'] },
  { key: 'interest', label: 'Sản phẩm / dịch vụ quan tâm', aliases: ['san pham dich vu quan tam', 'quan tam', 'dich vu quan tam', 'interest'] },
  { key: 'source', label: 'Nguồn', aliases: ['nguon', 'nguon lead', 'source'] },
  { key: 'note', label: 'Ghi chú', aliases: ['ghi chu', 'note', 'notes'] },
  { key: 'ownerEmail', label: 'Email người phụ trách', aliases: ['email nguoi phu trach', 'nguoi phu trach', 'phu trach', 'owner', 'owner email'] },
];
const LIMITS: Record<keyof LeadRow, number> = { name: 150, contactName: 100, phone: 30, email: 120, website: 200, industry: 100, need: 500, interest: 300, source: 100, note: 1000, ownerEmail: 120 };

/** Đọc CSV (RFC 4180): ngoặc kép, dấu phẩy / chấm phẩy / tab tự nhận, BOM, CRLF. */
export function parseCsv(text: string): string[][] {
  const t = text.replace(/^﻿/, ''), first = t.split(/\r?\n/, 1)[0] ?? '';
  const delim = [',', ';', '\t'].map(d => [d, first.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = []; let row: string[] = [], cur = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"' && cur === '') q = true;
    else if (ch === delim) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ''));
}
const unwrap = (s: string) => { const m = /^="(.*)"$/.exec(s.trim()); return (m ? m[1] : s).trim(); }; // ô dạng ="0912…" do file xuất ra để giữ số 0 đầu
export type HeaderMap = Partial<Record<keyof LeadRow, number>>;
export function mapHeaders(head: string[]): HeaderMap {
  const m: HeaderMap = {};
  const norm = (x: string) => fold(x).replace(/[^a-z0-9]+/g, ' ').trim();
  head.forEach((h, i) => { const f = norm(h); const col = COLUMNS.find(c => !(c.key in m) && (norm(c.label) === f || c.aliases.some(a => norm(a) === f))); if (col) m[col.key] = i; });
  return m;
}
export function rowsFrom(table: string[][]): { map: HeaderMap; rows: { line: number; data: LeadRow }[]; error: string | null } {
  if (table.length < 2) return { map: {}, rows: [], error: 'File không có dữ liệu (cần dòng tiêu đề và ít nhất một dòng dữ liệu).' };
  const map = mapHeaders(table[0]);
  if (map.name === undefined && map.contactName === undefined) return { map, rows: [], error: 'Không tìm thấy cột "Tên khách hàng / doanh nghiệp" hoặc "Người liên hệ". Hãy dùng file mẫu.' };
  if (map.phone === undefined && map.email === undefined) return { map, rows: [], error: 'Cần có cột "Số điện thoại" hoặc "Email".' };
  if (table.length - 1 > MAX_ROWS) return { map, rows: [], error: `File có ${table.length - 1} dòng, vượt giới hạn ${MAX_ROWS} dòng mỗi lần. Hãy chia nhỏ file.` };
  const rows = table.slice(1).map((r, i) => { const d = {} as LeadRow; for (const c of COLUMNS) d[c.key] = map[c.key] === undefined ? '' : unwrap(r[map[c.key]!] ?? ''); return { line: i + 2, data: d }; });
  return { map, rows, error: null };
}
/** SĐT chỉ giữ chữ số; +84 / 84 → 0. Trả '' nếu rỗng. */
export function normPhone(s: string): string { let d = s.replace(/[^\d+]/g, ''); if (d.startsWith('+84')) d = `0${d.slice(3)}`; else if (d.startsWith('84') && d.length >= 11) d = `0${d.slice(2)}`; d = d.replace(/\D/g, ''); return /^[35789]\d{8}$/.test(d) ? `0${d}` : d; } // Excel làm rơi số 0 đầu của ô số: 9 chữ số bắt đầu 3/5/7/8/9 → thêm 0
export const normEmail = (s: string) => s.trim().toLowerCase();
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export type Checked = { ok: true; value: LeadRow & { phoneKey: string; emailKey: string } } | { ok: false; error: string };
export function checkRow(raw: LeadRow): Checked {
  const v = { ...raw } as LeadRow; for (const k of Object.keys(v) as (keyof LeadRow)[]) { v[k] = String(v[k] ?? '').trim(); if (v[k].length > LIMITS[k]) return { ok: false, error: `Cột "${COLUMNS.find(c => c.key === k)!.label}" dài quá ${LIMITS[k]} ký tự.` }; }
  if (!v.name) v.name = v.contactName; // Lead cá nhân (vd. từ Facebook Lead Ads) chưa có tên công ty: dùng tên người liên hệ
  if (!v.name) return { ok: false, error: 'Thiếu tên khách hàng / doanh nghiệp (và cả tên người liên hệ).' };
  const phoneKey = normPhone(v.phone), emailKey = normEmail(v.email);
  if (!phoneKey && !emailKey) return { ok: false, error: 'Cần có số điện thoại hoặc email.' };
  if (v.phone && !/^\d{9,11}$/.test(phoneKey)) return { ok: false, error: `Số điện thoại "${v.phone}" không hợp lệ (cần 9–11 chữ số).` };
  if (v.email && !EMAIL.test(emailKey)) return { ok: false, error: `Email "${v.email}" không hợp lệ.` };
  if (v.website && !/^(https?:\/\/)?[^\s/$.?#][^\s]*\.[^\s]{2,}$/i.test(v.website)) return { ok: false, error: `Website "${v.website}" không hợp lệ.` };
  if (v.ownerEmail && !EMAIL.test(normEmail(v.ownerEmail))) return { ok: false, error: `Email người phụ trách "${v.ownerEmail}" không hợp lệ.` };
  return { ok: true, value: { ...v, phone: phoneKey || '', email: emailKey, phoneKey, emailKey } };
}
export type RowStatus = 'created' | 'duplicate' | 'error';
export interface RowResult { line: number; status: RowStatus; name: string; message: string; code?: string }
export const templateCsv = () => `﻿${COLUMNS.map(c => c.label).join(',')}\r\nCông ty ABC,Nguyễn Văn A,0901234567,a@abc.vn,abc.vn,Bất động sản,Cần làm website,Thiết kế web,Facebook,Khách gọi hỏi báo giá,\r\n`;
export const reportCsv = (rs: RowResult[]) => `﻿${['Dòng', 'Tên', 'Kết quả', 'Chi tiết'].join(',')}\r\n${rs.map(r => [r.line, r.name, r.status === 'created' ? 'Thành công' : r.status === 'duplicate' ? 'Trùng' : 'Lỗi', r.message].map(x => { const s = String(x).replace(/\r?\n/g, ' '); return /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\r\n')}\r\n`;
