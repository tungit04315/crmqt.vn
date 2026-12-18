import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_IDLE_MINUTES, idleMinutes, idleState } from './idle-core';

const MIN = 60_000;
describe('idleMinutes', () => {
  it('mặc định 30, kẹp giới hạn, bỏ giá trị sai', () => {
    assert.equal(idleMinutes(undefined), DEFAULT_IDLE_MINUTES); assert.equal(idleMinutes('abc'), 30); assert.equal(idleMinutes('0'), 30); assert.equal(idleMinutes(-5), 30);
    assert.equal(idleMinutes('45'), 45); assert.equal(idleMinutes(1), 2); assert.equal(idleMinutes(99999), 480); assert.equal(idleMinutes('12.9'), 12);
  });
});
describe('idleState', () => {
  it('đang dùng → cảnh báo trong 60 giây cuối → hết hạn', () => {
    assert.deepEqual(idleState(10 * MIN, 0, 30), { phase: 'active' });
    assert.deepEqual(idleState(29 * MIN - 1, 0, 30), { phase: 'active' });
    assert.deepEqual(idleState(29 * MIN, 0, 30), { phase: 'warn', remaining: 60 });
    assert.deepEqual(idleState(29 * MIN + 30_000, 0, 30), { phase: 'warn', remaining: 30 });
    assert.deepEqual(idleState(29 * MIN + 59_500, 0, 30), { phase: 'warn', remaining: 1 });
    assert.deepEqual(idleState(30 * MIN, 0, 30), { phase: 'expired' });
  });
  it('máy ngủ lâu rồi mở lại → hết hạn ngay; đồng hồ lùi không gây lỗi', () => {
    assert.deepEqual(idleState(8 * 60 * MIN, 0, 30), { phase: 'expired' }); assert.deepEqual(idleState(0, 5000, 30), { phase: 'active' });
  });
  it('thời hạn ngắn hơn thời gian cảnh báo thì cảnh báo ngay từ đầu', () => { assert.deepEqual(idleState(0, 0, 0.5), { phase: 'warn', remaining: 30 }); });
});
