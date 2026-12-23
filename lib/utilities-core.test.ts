import test from 'node:test';
import assert from 'node:assert/strict';
import { faviconOf, hostOf, normalizeUrl, parseBulk, parseUtilityInput } from './utilities-core';

test('normalizeUrl: thêm https, giữ http, từ chối giao thức khác', () => {
  assert.deepEqual(normalizeUrl('zalo.me'), { ok: true, value: 'https://zalo.me/' });
  assert.deepEqual(normalizeUrl(' http://a.vn/x?y=1 '), { ok: true, value: 'http://a.vn/x?y=1' });
  for (const bad of ['', 'javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'ftp://a.com', 'https://u:p@a.com', 'localhost', 'a b.com', 'https://' + 'a'.repeat(500) + '.com']) assert.equal(normalizeUrl(bad).ok, false, bad);
});
test('hostOf / faviconOf', () => {
  assert.equal(hostOf('https://www.google.com/maps'), 'google.com');
  assert.equal(faviconOf('https://www.notion.so'), 'https://www.google.com/s2/favicons?domain=notion.so&sz=64'); assert.equal(faviconOf('rác'), '');
});
test('parseUtilityInput: giới hạn độ dài, bắt buộc danh mục, trạng thái hợp lệ', () => {
  const ok = parseUtilityInput({ name: ' Google  Drive ', url: 'drive.google.com', description: 'Lưu trữ', categoryId: 'c1' }); assert.ok(ok.ok && ok.value.name === 'Google Drive' && ok.value.status === 'active');
  assert.equal(parseUtilityInput({ name: 'a'.repeat(81), url: 'a.com', categoryId: 'c' }).ok, false); assert.equal(parseUtilityInput({ name: 'a', url: 'a.com', description: 'x'.repeat(201), categoryId: 'c' }).ok, false);
  assert.equal(parseUtilityInput({ name: 'a', url: 'a.com' }).ok, false); assert.equal(parseUtilityInput({ name: 'a', url: 'a.com', categoryId: 'c', status: 'khác' }).ok, false);
});
test('parseBulk', () => {
  assert.deepEqual(parseBulk({ ids: ['a', 'a', 'b'], action: 'paused' }), { ok: true, value: { ids: ['a', 'b'], action: 'paused' } });
  assert.equal(parseBulk({ ids: [], action: 'delete' }).ok, false); assert.equal(parseBulk({ ids: ['a'], action: 'xóa' }).ok, false);
});
