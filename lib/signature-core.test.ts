import test from 'node:test';
import assert from 'node:assert/strict';
import { dataUrlBytes, fitWidth, hasInk, inkBounds, mid, pathLength, validateUpload } from './signature-core';

test('canvas trống / chỉ chấm nhỏ bị từ chối, nét thật được chấp nhận', () => {
  assert.equal(hasInk([]), false);
  assert.equal(hasInk([{ w: 0.01, pts: [{ x: 0.5, y: 0.5 }] }]), false);
  assert.equal(hasInk([{ w: 0.01, pts: [{ x: 0.5, y: 0.5 }, { x: 0.51, y: 0.5 }] }]), false);
  assert.equal(hasInk([{ w: 0.01, pts: [{ x: 0.1, y: 0.1 }, { x: 0.3, y: 0.2 }] }]), true);
});
test('độ dài, khung cắt (có tính bề dày nét), điểm giữa', () => {
  assert.equal(pathLength([{ x: 0, y: 0 }, { x: 3, y: 4 }]), 5);
  assert.deepEqual(inkBounds([{ w: 0.2, pts: [{ x: 1, y: 1 }, { x: 2, y: 3 }] }]), { x0: 0.9, y0: 0.9, x1: 2.1, y1: 3.1 });
  assert.equal(inkBounds([]), null); assert.deepEqual(mid({ x: 0, y: 0 }, { x: 2, y: 4 }), { x: 1, y: 2 });
});
test('kiểm tra tệp ảnh tải lên: loại, đuôi, kích thước', () => {
  assert.equal(validateUpload({ name: 'a.png', type: 'image/png', size: 1000 }), null);
  assert.equal(validateUpload({ name: 'a.JPG', type: 'image/jpeg', size: 1000 }), null);
  assert.equal(validateUpload({ name: 'a.jpeg', type: 'image/jpeg', size: 1000 }), null);
  assert.match(validateUpload({ name: 'a.gif', type: 'image/gif', size: 1000 })!, /PNG/);
  assert.match(validateUpload({ name: 'a.svg', type: 'image/svg+xml', size: 1000 })!, /PNG/);
  assert.match(validateUpload({ name: 'a.png.exe', type: 'image/png', size: 1000 })!, /PNG/);
  assert.match(validateUpload({ name: 'a.png', type: 'image/png', size: 6 * 1024 * 1024 })!, /5MB/);
  assert.match(validateUpload({ name: 'a.png', type: 'image/png', size: 0 })!, /trống/);
});
test('thu nhỏ giữ tỉ lệ, đo dung lượng data URL', () => {
  assert.deepEqual(fitWidth(2000, 1000, 800), { w: 800, h: 400 }); assert.deepEqual(fitWidth(500, 100, 800), { w: 500, h: 100 });
  assert.equal(dataUrlBytes('data:image/png;base64,QUJD'), 3); assert.equal(dataUrlBytes('data:image/png;base64,QUI='), 2);
});

import { cleanSignaturePixels } from './signature-core';
  const mk = (w: number, h: number, bg: number[], draw?: (set: (x: number, y: number, c: number[]) => void) => void) => {
    const d = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) d.set([bg[0], bg[1], bg[2], bg[3] ?? 255], i * 4);
    draw?.((x, y, c) => d.set([c[0], c[1], c[2], c[3] ?? 255], (y * w + x) * 4)); return d;
  };
  const px = (d: Uint8ClampedArray, w: number, x: number, y: number) => Array.from(d.slice((y * w + x) * 4, (y * w + x) * 4 + 4));
test('chữ trắng trên nền xanh → nền trong suốt, nét thành mực xanh đen', () => {
    const w = 40, h = 20, d = mk(w, h, [120, 150, 110], set => { for (let x = 10; x < 30; x++) set(x, 10, [255, 255, 255]); });
    assert.equal(cleanSignaturePixels(d, w, h), true);
    assert.equal(px(d, w, 2, 2)[3], 0, 'nền trong suốt'); assert.deepEqual(px(d, w, 15, 10), [30, 27, 75, 255]);
  });
test('mực đen trên giấy trắng → nền trong suốt, nét giữ màu gốc', () => {
    const w = 40, h = 20, d = mk(w, h, [250, 250, 250], set => { for (let x = 10; x < 30; x++) set(x, 10, [10, 10, 40]); });
    assert.equal(cleanSignaturePixels(d, w, h), true);
    assert.equal(px(d, w, 2, 2)[3], 0); assert.deepEqual(px(d, w, 15, 10), [10, 10, 40, 255]);
  });
test('ảnh đã trong suốt hoặc viền nhiễu thì giữ nguyên', () => {
    const w = 40, h = 20, t = mk(w, h, [0, 0, 0, 0], set => { set(20, 10, [0, 0, 0, 255]); });
    const before = Array.from(t); assert.equal(cleanSignaturePixels(t, w, h), false); assert.deepEqual(Array.from(t), before);
    const noisy = mk(w, h, [128, 128, 128]); for (let i = 0; i < w; i++) noisy.set([i % 2 ? 0 : 255, 80, 200, 255], i * 4);
    assert.equal(cleanSignaturePixels(noisy, w, h), false);
  });
