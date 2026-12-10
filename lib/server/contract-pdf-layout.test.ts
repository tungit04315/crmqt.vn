// Vị trí khối chữ ký & khối xác thực: evidenceGap = khoảng từ đáy khung ảnh tới đỉnh khối xác thực (nằm dưới dòng tên).
import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { PDFDocument } from 'pdf-lib';
import { sigPosition } from './contract-pdf';
import { shortHash, LAYOUT_VER } from './contract-sign';
import { stampSignature } from './pdf-stamp';
import { SIG_LAYOUT } from '../contract-doc/pdf-defs';

const start = { pageNumber: 2, left: 71, top: 300 };
test('sigPosition: evidenceGap theo từng mẫu, Bên A và Bên B cùng độ cao', () => {
  for (const kind of ['web', 'seo', 'tick'] as const) {
    const a = sigPosition(kind, start, 'A'), b = sigPosition(kind, start, 'B');
    assert.equal(a.evidenceGap, SIG_LAYOUT.nameBelowBox[kind] + SIG_LAYOUT.evidenceGap); assert.equal(a.evidenceGap, b.evidenceGap); assert.equal(a.y, b.y);
    assert.ok(a.evidenceGap! > 20, 'khối xác thực phải nằm thấp hơn dòng tên (~15pt cao)');
  }
});
test('shortHash: 8 đầu … 8 cuối; LAYOUT_VER có mặt', () => {
  const h = 'a'.repeat(8) + 'b'.repeat(48) + 'c'.repeat(8); assert.equal(shortHash(h), `${'a'.repeat(8)}…${'c'.repeat(8)}`); assert.equal(shortHash('abc'), 'abc'); assert.match(LAYOUT_VER, /^l\d+$/);
});
const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
test('stampSignature: evidenceGap đẩy khối chữ xuống thấp hơn (toạ độ y của văn bản nhỏ hơn)', async () => {
  const mk = async () => { const d = await PDFDocument.create(); d.addPage([595, 842]); return new Uint8Array(await d.save({ useObjectStreams: false })); };
  const info = { signerName: 'A', signedAtText: 't', method: 'm', verification: 'v' };
  const ys = async (gap?: number) => {
    const out = await stampSignature(await mk(), PNG, { page: 1, x: 100, y: 100, width: 150, height: 52, ...(gap === undefined ? {} : { evidenceGap: gap }) }, info);
    const raw = Buffer.from(out).toString('latin1'); let content = raw; // nội dung trang do pdf-lib nén Flate → giải nén các luồng rồi đọc toạ độ lệnh vẽ chữ
    for (const m of raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) { try { content += '\n' + inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1'); } catch { /* không phải luồng nén */ } }
    return [...content.matchAll(/1 0 0 1 ([\d.]+) ([\d.]+) Tm/g)].map(x => Number(x[2]));
  };
  const old = await ys(), neu = await ys(22);
  assert.ok(old.length >= 4 && neu.length === old.length, `tìm thấy ${old.length} dòng chữ`);
  assert.ok(Math.abs((old[0] - neu[0]) - (22 + 5.5 - 9 - 5.5)) < 0.01, 'dịch xuống đúng 13pt (22 − 9)');
});
