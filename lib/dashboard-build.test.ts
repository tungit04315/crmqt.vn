import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { colorStages, STAGE_FALLBACK_COLOR } from './dashboard-build';

const stages = [{ name: 'Mới', color: '#3b82f6' }, { name: 'Đã liên hệ', color: '#06b6d4' }, { name: 'Gửi báo giá', color: '#8b5cf6' }, { name: 'Đàm phán', color: '#f59e0b' }];
describe('Pipeline trên Tổng quan dùng màu và thứ tự giai đoạn của trang Pipeline', () => {
  it('gắn đúng màu giai đoạn và xếp theo thứ tự giai đoạn (không theo giá trị)', () => {
    const r = colorStages([{ name: 'Đàm phán', value: 7 }, { name: 'Mới', value: 6 }, { name: 'Gửi báo giá', value: 5 }], stages)!;
    assert.deepEqual(r.map(x => [x.name, x.color]), [['Mới', '#3b82f6'], ['Gửi báo giá', '#8b5cf6'], ['Đàm phán', '#f59e0b']]);
  });
  it('giai đoạn đã bị xóa khỏi cấu hình: xếp cuối, màu xám; không có dữ liệu → null', () => {
    const r = colorStages([{ name: 'Cũ', value: 1 }, { name: 'Mới', value: 1 }], stages)!;
    assert.deepEqual(r.map(x => x.name), ['Mới', 'Cũ']); assert.equal(r[1].color, STAGE_FALLBACK_COLOR); assert.equal(colorStages(undefined, stages), null);
  });
});
