import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PREFS, isAvatarDataUrl, normalizePrefs, parsePrefs, parseProfilePatch } from './profile-core';

const okAvatar = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ';
describe('parseProfilePatch', () => {
  it('chỉ nhận họ tên, SĐT, ảnh, tùy chọn; bỏ qua vai trò / email / phòng ban', () => {
    const r = parseProfilePatch({ displayName: '  Tô   Quốc Tùng ', phoneNumber: '0776 114 101', role: 'super_admin', email: 'x@y.z', departmentId: 'd', status: 'active' });
    assert.ok(r.ok); assert.deepEqual(r.value, { displayName: 'Tô Quốc Tùng', phoneNumber: '0776 114 101' });
    assert.ok(!('role' in r.value));
  });
  it('kiểm tra họ tên và số điện thoại', () => {
    assert.equal(parseProfilePatch({ displayName: 'A' }).ok, false);
    assert.equal(parseProfilePatch({ displayName: 'x'.repeat(81) }).ok, false);
    assert.equal(parseProfilePatch({ phoneNumber: 'abc' }).ok, false);
    assert.equal(parseProfilePatch({ phoneNumber: '123' }).ok, false);
    const r = parseProfilePatch({ phoneNumber: '  ' }); assert.ok(r.ok); assert.equal(r.value.phoneNumber, null);
  });
  it('không có gì để cập nhật → lỗi', () => { assert.equal(parseProfilePatch({}).ok, false); assert.equal(parseProfilePatch({ role: 'director' }).ok, false); });
  it('ảnh đại diện: chỉ nhận data URL ảnh hợp lệ, đúng chữ ký, không quá lớn', () => {
    assert.equal(isAvatarDataUrl(okAvatar), true);
    assert.equal(isAvatarDataUrl('data:image/png;base64,/9j/4AAQ'), false, 'khai báo png nhưng nội dung là jpeg');
    assert.equal(isAvatarDataUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
    assert.equal(isAvatarDataUrl('https://evil.example/a.png'), false);
    assert.equal(isAvatarDataUrl(`data:image/jpeg;base64,/9j/${'A'.repeat(80_000)}`), false);
    assert.equal(parseProfilePatch({ avatarUrl: okAvatar }).ok, true);
    const r = parseProfilePatch({ avatarUrl: null }); assert.ok(r.ok); assert.equal(r.value.avatarUrl, null);
    assert.equal(parseProfilePatch({ avatarUrl: 'javascript:alert(1)' }).ok, false);
  });
});
describe('tùy chọn', () => {
  it('normalizePrefs khoan dung: thiếu / sai → mặc định, lọc loại thông báo lạ', () => {
    assert.deepEqual(normalizePrefs(undefined), DEFAULT_PREFS);
    const p = normalizePrefs({ notifyOff: ['task', 'task', 'bogus', 5], calendarView: 'year', landing: '/admin', calendarMineOnly: 'x', sidebarCollapsed: true });
    assert.deepEqual(p, { notifyOff: ['task'], calendarView: 'month', calendarMineOnly: true, landing: '/dashboard', sidebarCollapsed: true });
  });
  it('parsePrefs nghiêm ngặt', () => {
    const good = { notifyOff: ['care'], calendarView: 'week', calendarMineOnly: false, landing: '/tasks', sidebarCollapsed: true };
    const r = parsePrefs(good); assert.ok(r.ok); assert.deepEqual(r.value, good);
    assert.equal(parsePrefs({ ...good, landing: 'https://evil.example' }).ok, false);
    assert.equal(parsePrefs({ ...good, notifyOff: ['bogus'] }).ok, false);
    assert.equal(parsePrefs({ ...good, calendarView: 'year' }).ok, false);
    assert.equal(parsePrefs({ ...good, sidebarCollapsed: 'yes' }).ok, false);
  });
});
