import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { codeFromText, newLinkCode, parseIncoming, reminderText, webhookSecret } from './zalo-core';

describe('zalo-core', () => {
  it('mã liên kết 6 ký tự không có ký tự dễ nhầm', () => { for (let i = 0; i < 50; i++) assert.match(newLinkCode(), /^[A-HJ-NP-Z2-9]{6}$/); });
  it('đọc mã từ tin nhắn tự do', () => {
    assert.equal(codeFromText('abc234'), 'ABC234'); assert.equal(codeFromText('Mã của tôi: abc 234'), 'ABC234');
    assert.equal(codeFromText('xin chào'), null); assert.equal(codeFromText('ABC10O'), null);
  });
  it('khóa webhook dài 64 ký tự và phụ thuộc token', () => { assert.equal(webhookSecret('a'.repeat(20)).length, 64); assert.notEqual(webhookSecret('a'.repeat(20)), webhookSecret('b'.repeat(20))); });
  it('đọc payload webhook', () => {
    assert.deepEqual(parseIncoming({ ok: true, result: { event_name: 'message.text.received', message: { chat: { id: '123' }, text: 'hi' } } }), { chatId: '123', text: 'hi' });
    assert.equal(parseIncoming({ result: { message: { chat: { id: '1' } } } }), null); assert.equal(parseIncoming(null), null);
  });
  it('soạn tin nhắc việc', () => {
    const t = reminderText({ kind: 'before', code: 'CV001', title: 'Gọi khách', deadlineText: '10:00 14/12', minutesLeft: 120, ownerName: 'An' }, 'https://x.vn', '/tasks/1');
    assert.match(t, /còn khoảng 2 giờ/); assert.match(t, /https:\/\/x\.vn\/tasks\/1/);
    assert.match(reminderText({ kind: 'overdue', code: 'C', title: 'T', deadlineText: 'd', minutesLeft: -5, ownerName: 'A' }, '', ''), /QUÁ HẠN/);
  });
});
