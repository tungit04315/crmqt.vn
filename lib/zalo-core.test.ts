import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { humanDuration, codeFromText, newLinkCode, parseIncoming, reminderText, webhookSecret } from './zalo-core';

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
  it('tin nhắc đầy đủ thông tin, bố cục theo khối, bỏ dòng thiếu dữ liệu', () => {
    const full = reminderText({ kind: 'before', code: 'CV00012', title: 'Gọi khách ABC', deadlineText: '10:00 14/12/2026', minutesLeft: 135, ownerName: 'An', priority: 'Cao', type: 'Gọi điện', status: 'Đang làm', progress: 40,
      startText: '08:00 14/12/2026', assignerName: 'Bình', collaborators: ['Chi', 'Dũng'], customer: 'KH001 – Công ty X', checklist: { done: 2, total: 5 }, description: 'Xác nhận\nbáo giá' }, 'https://x.vn', '/tasks/9');
    for (const re of [/SẮP ĐẾN HẠN/, /CV00012 – Gọi khách ABC/, /Ưu tiên: Cao/, /Loại: Gọi điện/, /Trạng thái: Đang làm · Tiến độ 40%/, /Bắt đầu: 08:00/, /còn khoảng 2 giờ 15 phút/, /Người giao: Bình/, /Phối hợp: Chi, Dũng/, /KH001 – Công ty X/, /Checklist: 2\/5/, /Xác nhận báo giá/, /https:\/\/x\.vn\/tasks\/9/]) assert.match(full, re);
    const min = reminderText({ kind: 'before', code: 'C', title: 'T', deadlineText: 'd', minutesLeft: 30, ownerName: 'A' }, '', ''); assert.doesNotMatch(min, /Ưu tiên|Phối hợp|Khách hàng|Checklist|Mở công việc|undefined/);
    const ov = reminderText({ kind: 'overdue', code: 'C', title: 'T', deadlineText: 'd', minutesLeft: 3000, ownerName: 'A' }, '', ''); assert.match(ov, /ĐÃ QUÁ HẠN/); assert.match(ov, /đã quá hạn 2 ngày 2 giờ/);
    assert.ok(reminderText({ ...{ kind: 'before' as const, code: 'C', title: 'T', deadlineText: 'd', minutesLeft: 5, ownerName: 'A' }, description: 'x'.repeat(5000) }, '', '').length <= 2000);
  });
  it('humanDuration', () => { assert.equal(humanDuration(35), '35 phút'); assert.equal(humanDuration(60), '1 giờ'); assert.equal(humanDuration(1440), '1 ngày'); assert.equal(humanDuration(-90), '1 giờ 30 phút'); });
});
