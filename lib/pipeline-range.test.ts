import test from 'node:test';
import assert from 'node:assert/strict';
import { isOverdueOpp, matchRange } from './pipeline-core';

const o = { expectedCloseDate: '2026-12-15', createdAt: '2026-11-30T18:00:00.000Z', closedAt: null as string | null };
test('matchRange: không giới hạn khi range = null', () => assert.ok(matchRange(o, 'expected', null)));
test('matchRange: theo ngày dự kiến chốt (đóng hai đầu)', () => {
  assert.ok(matchRange(o, 'expected', { from: '2026-12-15', to: '2026-12-15' }));
  assert.ok(!matchRange(o, 'expected', { from: '2026-12-16', to: '2026-12-31' }));
});
test('matchRange: ngày tạo đổi sang giờ Việt Nam', () => {
  // 18:00 UTC ngày 30/11 = 01:00 ngày 01/12 giờ VN
  assert.ok(matchRange(o, 'created', { from: '2026-12-01', to: '2026-12-01' }));
  assert.ok(!matchRange(o, 'created', { from: '2026-11-30', to: '2026-11-30' }));
});
test('matchRange: thiếu mốc ngày thì không khớp khoảng nào', () => {
  assert.ok(!matchRange(o, 'closed', { from: '2026-01-01', to: '2026-12-31' }));
  assert.ok(!matchRange({ ...o, expectedCloseDate: null }, 'expected', { from: '2026-01-01', to: '2026-12-31' }));
});
test('isOverdueOpp: chỉ cơ hội đang mở và quá ngày dự kiến', () => {
  assert.ok(isOverdueOpp({ status: 'open', expectedCloseDate: '2026-12-01' }, '2026-12-21'));
  assert.ok(!isOverdueOpp({ status: 'won', expectedCloseDate: '2026-12-01' }, '2026-12-21'));
  assert.ok(!isOverdueOpp({ status: 'open', expectedCloseDate: null }, '2026-12-21'));
});
