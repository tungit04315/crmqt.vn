import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { checkRow, mapHeaders, normPhone, parseCsv, rowsFrom, templateCsv, type LeadRow } from './lead-import-core';

const row = (o: Partial<LeadRow>): LeadRow => ({ name: 'Công ty A', contactName: '', phone: '', email: '', website: '', industry: '', need: '', interest: '', source: '', note: '', ownerEmail: '', ...o });
describe('đọc CSV', () => {
  it('ngoặc kép, dấu phẩy trong ô, xuống dòng trong ô, BOM, CRLF', () => { assert.deepEqual(parseCsv('﻿a,b\r\n"x, y","l1\nl2"\r\n'), [['a', 'b'], ['x, y', 'l1\nl2']]); assert.deepEqual(parseCsv('a,"he said ""hi"""\n'), [['a', 'he said "hi"']]); });
  it('tự nhận dấu chấm phẩy (Excel Việt Nam) và bỏ dòng trống', () => assert.deepEqual(parseCsv('a;b\n1;2\n;\n'), [['a', 'b'], ['1', '2']]));
  it('file mẫu đọc lại được và qua kiểm tra', () => { const r = rowsFrom(parseCsv(templateCsv())); assert.equal(r.error, null); assert.equal(r.rows.length, 1); assert.ok(checkRow(r.rows[0].data).ok); });
});
describe('nhận diện cột & chuẩn hóa', () => {
  it('tiêu đề tiếng Việt có dấu / không dấu / tiếng Anh', () => { const m = mapHeaders(['Tên', 'SĐT', 'E-mail', 'Nguồn lead', 'Người phụ trách']); assert.deepEqual([m.name, m.phone, m.email, m.source, m.ownerEmail], [0, 1, 2, 3, 4]); });
  it('thiếu cột bắt buộc / quá nhiều dòng → lỗi rõ ràng', () => { assert.ok(rowsFrom([['Ghi chú'], ['x']]).error); assert.ok(rowsFrom([['Tên'], ['x']]).error); assert.ok(rowsFrom([['Tên', 'SĐT'], ...Array.from({ length: 5001 }, () => ['a', '0901234567'])]).error); });
  it('ô ="0912…" (file xuất ra) được đọc lại đúng', () => assert.equal(rowsFrom([['Tên', 'SĐT'], ['A', '="0901234567"']]).rows[0].data.phone, '0901234567'));
  it('SĐT về dạng chữ số, +84 → 0', () => { assert.equal(normPhone('+84 901.234.567'), '0901234567'); assert.equal(normPhone('0901 234 567'), '0901234567'); assert.equal(normPhone('84901234567'), '0901234567'); assert.equal(normPhone('901234567'), '0901234567'); assert.equal(normPhone('123456789'), '123456789'); });
});
describe('kiểm tra dòng', () => {
  it('thiếu tên / thiếu cả SĐT và email / sai định dạng → lỗi có lý do', () => { for (const r of [row({ name: '', phone: '0901234567' }), row({}), row({ phone: '123' }), row({ email: 'abc' }), row({ phone: '0901234567', website: 'khong hop le' }), row({ phone: '0901234567', name: 'x'.repeat(200) })]) { const c = checkRow(r); assert.equal(c.ok, false); } });
  it('chưa có tên công ty thì lấy tên người liên hệ làm tên Lead', () => { const c = checkRow(row({ name: '', contactName: 'Nguyễn Xuân Đức', phone: '0943818183' })); assert.ok(c.ok); if (c.ok) assert.equal(c.value.name, 'Nguyễn Xuân Đức'); assert.equal(rowsFrom([['Người liên hệ', 'SĐT'], ['A', '0901234567']]).error, null); });
  it('dòng hợp lệ trả về khóa chuẩn hóa', () => { const c = checkRow(row({ phone: '+84 901 234 567', email: ' A@B.VN ' })); assert.ok(c.ok); if (c.ok) { assert.equal(c.value.phoneKey, '0901234567'); assert.equal(c.value.emailKey, 'a@b.vn'); } });
});
