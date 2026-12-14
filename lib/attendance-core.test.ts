import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { distanceM, lateMinutes, parseGeo, vnDate, vnTime, workUnits } from './attendance-core';
import { DEFAULT_SETTINGS } from './payroll-core';

const at = (iso: string) => Date.parse(iso); // iso kèm +07:00
const S = { ...DEFAULT_SETTINGS, workStart: '08:00', graceMinutes: 10, halfDayHours: 4, fullDayHours: 8 };
describe('chấm công (hàm thuần)', () => {
  it('giờ Việt Nam: 00:30 sáng ngày mới vẫn tính đúng ngày', () => { assert.equal(vnDate(at('2026-12-15T00:30:00+07:00')), '2026-12-15'); assert.equal(vnDate(at('2026-12-14T23:59:00+07:00')), '2026-12-14'); assert.equal(vnTime(at('2026-12-14T08:05:00+07:00')), '08:05'); });
  it('khoảng cách GPS', () => { assert.ok(Math.abs(distanceM({ lat: 10.7769, lng: 106.7009 }, { lat: 10.7769, lng: 106.7019 }) - 109) < 5); assert.equal(distanceM({ lat: 1, lng: 1 }, { lat: 1, lng: 1 }), 0); });
  it('đi trễ: trừ số phút được bỏ qua', () => { assert.equal(lateMinutes(S, at('2026-12-14T08:10:00+07:00')), 0); assert.equal(lateMinutes(S, at('2026-12-14T08:25:00+07:00')), 15); assert.equal(lateMinutes(S, at('2026-12-14T07:50:00+07:00')), 0); });
  it('ngày công theo số giờ làm; chưa ra ca = 0', () => {
    const i = at('2026-12-14T08:00:00+07:00');
    assert.deepEqual(workUnits(S, i, at('2026-12-14T17:30:00+07:00')), { hours: 9.5, units: 1 }); assert.equal(workUnits(S, i, at('2026-12-14T12:00:00+07:00')).units, 0.5); assert.equal(workUnits(S, i, at('2026-12-14T10:00:00+07:00')).units, 0); assert.equal(workUnits(S, i, null).units, 0);
  });
  it('tọa độ sai bị từ chối', () => { assert.equal(parseGeo({ lat: 91, lng: 0 }), null); assert.equal(parseGeo({}), null); assert.deepEqual(parseGeo({ lat: '10.5', lng: 106, accuracy: 12.4 }), { lat: 10.5, lng: 106, accuracy: 12 }); });
});
