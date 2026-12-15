// Xuất bảng lương và file chuyển khoản hàng loạt (CSV mở bằng Excel). Chỉ khi kỳ lương đã duyệt; xuất file ngân hàng ghi nhật ký vì có số tài khoản đầy đủ.
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from './firebase-admin';
import { HttpError } from './errors';
import type { Ctx } from './auth';
import { decryptField } from './field-crypto';
import { hrFinance } from '../hr-core';
import { BANKS } from '../vietqr-core';
import { noAccent, textCell, toCsv } from '../csv-core';
import { parseMonthKey } from '../payroll-calc';

export async function exportPeriod(c: Ctx, month: string, kind: unknown) {
  if (!hrFinance(c.role)) throw new HttpError(403, 'forbidden', 'Bạn không có quyền xuất bảng lương.');
  const m = parseMonthKey(month); if (!m) throw new HttpError(400, 'invalid', 'Kỳ lương không hợp lệ.');
  if (kind !== 'payroll' && kind !== 'bank') throw new HttpError(400, 'invalid', 'Loại file không hợp lệ.');
  const db = adminDb(), p = (await db.doc(`payrollPeriods/${c.orgId}_${m}`).get()).data();
  if (!p) throw new HttpError(404, 'not-found', 'Chưa có kỳ lương này.');
  if (p.status !== 'approved' && p.status !== 'paid') throw new HttpError(409, 'state', 'Chỉ xuất được sau khi kỳ lương đã được duyệt.');
  const [ls, es, ds] = await Promise.all([db.collection('payrollLines').where('organizationId', '==', c.orgId).where('month', '==', m).get(), db.collection('employees').where('organizationId', '==', c.orgId).get(), db.collection('departments').where('organizationId', '==', c.orgId).get()]);
  const emp = new Map(es.docs.map(e => [e.id, e.data()] as const)), dept = new Map(ds.docs.map(d => [d.id, (d.data().name ?? '') as string] as const)), lines = ls.docs.map(d => d.data()).sort((a, b) => String(a.code).localeCompare(String(b.code))), label = m.split('-').reverse().join('/');
  let csv: string;
  if (kind === 'payroll') {
    csv = toCsv([[`BẢNG LƯƠNG THÁNG ${label}`], [], ['STT', 'Mã NV', 'Họ tên', 'Phòng ban', 'Ngày công', 'Ngày công chuẩn', 'Lương cơ bản', 'Phụ cấp', 'Thưởng', 'Hoa hồng', 'Tổng thu nhập', 'Khấu trừ', 'Thực lĩnh', 'Ghi chú'],
      ...lines.map((l, i) => [i + 1, l.code, l.name, dept.get(emp.get(l.employeeId)?.departmentId) ?? '', l.workedDays, l.standardDays, l.baseSalary, l.allowanceTotal, l.bonusTotal, l.commission, l.gross, l.deductionTotal, l.net, l.note ?? '']),
      ['', '', 'TỔNG', '', '', '', ...['baseSalary', 'allowanceTotal', 'bonusTotal', 'commission', 'gross', 'deductionTotal', 'net'].map(k => lines.reduce((s, l) => s + (Number(l[k]) || 0), 0)), '']]);
  } else {
    const rows: (string | number)[][] = []; let missing = 0;
    for (const l of lines) {
      if (!(l.net > 0)) continue;
      const e = emp.get(l.employeeId) ?? {}, bank = BANKS.find(b => b.bin === e.bankBin);
      let acc = ''; if (e.accountEnc) acc = decryptField(e.accountEnc);
      const ok = !!(acc && bank && e.accountHolder); if (!ok) missing++;
      rows.push([rows.length + 1, l.code, e.accountHolder ?? noAccent(l.name).toUpperCase(), acc ? textCell(acc) : '', bank?.name ?? '', l.net, `LUONG THANG ${label} ${noAccent(l.name).toUpperCase()}`, ok ? '' : 'THIẾU THÔNG TIN NGÂN HÀNG']);
    }
    csv = toCsv([[`DANH SÁCH CHUYỂN KHOẢN LƯƠNG THÁNG ${label}`, '', '', '', '', '', `Ngày trả dự kiến: ${p.payDate}`], [], ['STT', 'Mã NV', 'Tên chủ tài khoản', 'Số tài khoản', 'Ngân hàng', 'Số tiền', 'Nội dung chuyển khoản', 'Ghi chú'], ...rows,
      ['', '', 'TỔNG', '', '', rows.reduce((s, r) => s + Number(r[5]), 0), `${rows.length} người${missing ? `, ${missing} thiếu thông tin` : ''}`, '']]);
    await db.collection('hrAudit').doc().set({ organizationId: c.orgId, employeeId: '*', actorUid: c.uid, actorName: c.name, action: 'payroll-export-bank', detail: { month: m, rows: rows.length }, at: FieldValue.serverTimestamp() });
  }
  return new Response(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Disposition': `attachment; filename="${kind === 'bank' ? 'chuyen-khoan-luong' : 'bang-luong'}-${m}.csv"` } });
}
