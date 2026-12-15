import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { cell, noAccent, textCell, toCsv } from './csv-core';

describe('CSV', () => {
  it('chống chèn công thức, bọc ngoặc kép khi có dấu phẩy / ngoặc kép / xuống dòng', () => { assert.equal(cell('=1+1'), "'=1+1"); assert.equal(cell('a,b'), '"a,b"'); assert.equal(cell('nói "hi"'), '"nói ""hi"""'); assert.equal(cell('a\nb'), 'a b'); assert.equal(cell(5), '5'); assert.equal(cell(null), ''); });
  it('số tài khoản giữ số 0 đầu; có BOM UTF-8', () => { assert.equal(cell(textCell('0011223344')), '="0011223344"'); assert.equal(textCell('12 34'), '12 34'); assert.ok(toCsv([['Đ']]).startsWith('﻿')); });
  it('bỏ dấu tiếng Việt', () => assert.equal(noAccent('Nguyễn Đức Thắng'), 'Nguyen Duc Thang'));
});
