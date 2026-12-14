import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { hrScope, maskNumber, parseEmployee } from './hr-core';

describe('hồ sơ nhân sự (hàm thuần)', () => {
  it('phạm vi theo vai trò', () => { assert.equal(hrScope('director'), 'full'); assert.equal(hrScope('accountant'), 'finance'); assert.equal(hrScope('manager'), 'dept'); assert.equal(hrScope('sales'), 'self'); });
  it('che số, chỉ giữ 4 số cuối', () => { assert.equal(maskNumber('6789'), '••••6789'); assert.equal(maskNumber(null), ''); });
  it('kiểm tra dữ liệu', () => {
    assert.equal(parseEmployee({ fullName: 'A' }).ok, false);
    assert.equal(parseEmployee({ fullName: 'Nguyễn An', cccd: '123' }).ok, false);
    assert.equal(parseEmployee({ fullName: 'Nguyễn An', bankBin: '000' }).ok, false);
    assert.equal(parseEmployee({ fullName: 'Nguyễn An', dob: '2000-13-45x' }).ok, false);
    const r = parseEmployee({ fullName: 'Nguyễn An', cccd: '012345678901', account: '1234 5678-90', bankBin: '970436' });
    assert.ok(r.ok); if (r.ok) { assert.equal(r.value.account, '1234567890'); assert.equal(r.value.kind, 'staff'); }
  });
  it('cập nhật một phần chỉ kiểm tra khóa có mặt', () => { const r = parseEmployee({ title: 'Kế toán' }, true); assert.ok(r.ok); if (r.ok) assert.deepEqual(Object.keys(r.value), ['title']); });
});
