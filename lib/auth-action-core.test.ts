import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { actionError, checkPassword, parseActionParams } from './auth-action-core';

describe('liên kết email', () => {
  it('đọc tham số, bỏ mode lạ', () => {
    assert.deepEqual(parseActionParams('?mode=resetPassword&oobCode=abc&apiKey=x'), { mode: 'resetPassword', code: 'abc' });
    assert.equal(parseActionParams('?mode=hack&oobCode=a').mode, null); assert.equal(parseActionParams('').code, '');
  });
  it('kiểm tra mật khẩu', () => {
    assert.match(checkPassword('abc123', 'abc123').error!, /8 ký tự/); assert.match(checkPassword('abcdefgh', 'abcdefgh').error!, /chữ và số/);
    assert.match(checkPassword('abcd1234', 'abcd12345').error!, /không khớp/); assert.equal(checkPassword('abcd1234', 'abcd1234').ok, true);
    assert.ok(checkPassword('Abcdef1234!x', 'x').score === 4 && checkPassword('a', '').score === 0);
  });
  it('thông báo lỗi tiếng Việt', () => { assert.match(actionError('auth/expired-action-code'), /hết hạn/); assert.match(actionError(undefined), /Không thể/); });
});
