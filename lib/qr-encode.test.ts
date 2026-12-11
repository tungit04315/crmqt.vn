import test from 'node:test';
import assert from 'node:assert/strict';
import { qrMatrix, qrPng } from './qr-encode';

test('qrMatrix kích thước theo phiên bản và có finder pattern', () => {
  const m = qrMatrix('hello'); assert.equal(m.length, 21); assert.ok(m[0][0] && m[0][6] && m[6][0] && !m[1][1]);
  assert.equal(qrMatrix('x'.repeat(100)).length, 17 + 4 * 6); assert.throws(() => qrMatrix('x'.repeat(400)));
});
test('qrPng là PNG hợp lệ', () => {
  const b = qrPng('hello', 4, 2); assert.equal(b.subarray(1, 4).toString(), 'PNG'); assert.equal(b.readUInt32BE(16), (21 + 4) * 4);
});
