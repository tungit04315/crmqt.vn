import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dataUrlBytes, scaleToFit } from './image-webp';

describe('nén ảnh (phần thuần)', () => {
  it('scaleToFit: thu nhỏ theo cạnh dài, giữ tỉ lệ, không phóng to', () => {
    assert.deepEqual(scaleToFit(4000, 2000, 1600), { w: 1600, h: 800 }); assert.deepEqual(scaleToFit(1000, 3000, 1500), { w: 500, h: 1500 }); assert.deepEqual(scaleToFit(800, 600, 1600), { w: 800, h: 600 });
    assert.deepEqual(scaleToFit(1, 5000, 100), { w: 1, h: 100 });
  });
  it('dataUrlBytes ước lượng đúng', () => assert.equal(dataUrlBytes(`data:image/webp;base64,${'A'.repeat(400)}`), 300));
});
