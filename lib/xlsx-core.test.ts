import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isZip, readXlsx } from './xlsx-core';
import { checkRow, rowsFrom } from './lead-import-core';

const buf = new Uint8Array(readFileSync(new URL('./__fixtures__/leads.xlsx', import.meta.url)));
describe('đọc .xlsx', () => {
  it('nhận diện file zip; đọc sheet đầu, bỏ dòng trống, giải mã ký tự đặc biệt và xuống dòng trong ô', async () => {
    assert.ok(isZip(buf)); const t = await readXlsx(buf);
    assert.equal(t.length, 4); assert.deepEqual(t[0].slice(0, 3), ['Tên khách hàng / doanh nghiệp', 'Người liên hệ', 'Số điện thoại']);
    assert.equal(t[1][0], 'Công ty <A> & B'); assert.equal(t[3][4], 'có "ngoặc" & xuống\ndòng'); assert.equal(t[2][2], '901234568');
  });
  it('đi qua đúng quy trình nhập: ô số mất số 0 đầu vẫn nhận ra SĐT', async () => {
    const r = rowsFrom(await readXlsx(buf)); assert.equal(r.error, null); const c = r.rows.map(x => checkRow(x.data));
    assert.ok(c[0].ok); assert.ok(c[1].ok && c[1].value.phoneKey === '0901234568'); assert.ok(c[2].ok);
  });
  it('file hỏng / không phải xlsx → lỗi rõ ràng', async () => { await assert.rejects(readXlsx(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24])), /không phải|hợp lệ/i); assert.equal(isZip(new TextEncoder().encode('a,b\n1,2')), false); });
});
