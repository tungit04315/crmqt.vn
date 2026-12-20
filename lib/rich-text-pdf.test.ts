import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { descriptionToPdf, parseHtml, richToPdf } from './rich-text-pdf';
import { descHtml, descText, plainToHtml } from './rich-text';

const flat = (x: unknown): string => JSON.stringify(x);
describe('rich-text', () => {
  it('văn bản thuần cũ → mỗi dòng một đoạn, thoát ký tự; HTML mới được làm sạch', () => {
    assert.equal(plainToHtml('a < b\n\n✓ Audit'), '<p>a &lt; b</p><p>✓ Audit</p>');
    assert.equal(descHtml('Dòng 1\nDòng 2'), '<p>Dòng 1</p><p>Dòng 2</p>');
    assert.doesNotMatch(descHtml('<p onclick="x()">a</p><script>alert(1)</script>'), /onclick|script/); assert.equal(descHtml('<p></p>'), ''); assert.equal(descText('<p>A</p><p>B</p>'), 'A B');
  });
});
describe('richToPdf', () => {
  it('đoạn: đậm/nghiêng/gạch chân/màu/nền/căn lề/thụt lề/giãn dòng', () => {
    const [p] = richToPdf('<p style="text-align: center; line-height: 1.5; margin-left: 24px">Xin <strong>chào</strong> <em>bạn</em> <u>u</u> <s>s</s> <span style="color: #dc2626; font-size: 30px">đỏ</span> <mark data-color="#fef08a" style="background-color: #fef08a">nền</mark></p>');
    assert.equal(p.alignment, 'center'); assert.equal(p.lineHeight, 1.5); assert.equal(Math.round((p.margin as number[])[0] * 100), Math.round(24 * 8.5 / 15 * 100));
    const runs = p.text as Record<string, unknown>[], by = (t: string) => runs.find(r => r.text === t)!;
    assert.equal(by('chào').bold, true); assert.equal(by('bạn').italics, true); assert.deepEqual(by('u').decoration, ['underline']); assert.deepEqual(by('s').decoration, ['lineThrough']);
    assert.equal(by('đỏ').color, '#dc2626'); assert.equal(by('đỏ').fontSize, Math.round(30 * 8.5 / 15 * 100) / 100); assert.equal(by('nền').background, '#fef08a');
  });
  it('tiêu đề đậm và to hơn; khối mã, trích dẫn, đường kẻ', () => {
    const out = richToPdf('<h2>Gói SEO</h2><blockquote><p>Lưu ý</p></blockquote><pre><code>a\n  b</code></pre><hr>'), r = (out[0].text as Record<string, unknown>[])[0];
    assert.equal(r.bold, true); assert.ok((r.fontSize as number) > 8.5 * 1.3); assert.ok('table' in out[1]); assert.ok('table' in out[2]); assert.ok('canvas' in out[3]);
    assert.match(flat(out[2]), /preserveLeadingSpaces/); assert.match(flat(out[2]), /a\\n {2}b/);
  });
  it('danh sách gạch đầu dòng, đánh số có start, lồng nhau, tick', () => {
    const out = richToPdf('<ul><li><p>A</p><ul><li><p>A1</p></li></ul></li><li><p>B</p></li></ul><ol start="3"><li><p>C</p></li></ol><ul data-type="taskList"><li data-checked="true"><label><input type="checkbox"></label><div><p>Xong</p></div></li><li data-checked="false"><label><input></label><div><p>Chưa</p></div></li></ul>');
    assert.equal((out[0].ul as unknown[]).length, 2); assert.match(flat(out[0]), /A1/); assert.equal(out[1].start, 3); assert.match(flat(out[2]), /\[√\] /); assert.match(flat(out[2]), /\[ \] /); assert.equal(out[2].type, 'none');
  });
  it('thay ký tự phông PDF không có (✓ → √); liên kết chỉ http/mailto/tel; bảng rút gọn thành dòng', () => {
    assert.match(flat(descriptionToPdf('✓ Nghiên cứu từ khóa')), /√ Nghiên cứu từ khóa/);
    const a = richToPdf('<p><a href="https://x.vn">x</a> <a href="javascript:alert(1)">y</a></p>')[0].text as Record<string, unknown>[];
    assert.equal(a[0].link, 'https://x.vn'); assert.equal(a.find(r => r.text === 'y')!.link, undefined);
    assert.match(flat(richToPdf('<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>')), /A[^]*\|[^]*B/);
  });
  it('mô tả rỗng → không có nội dung; văn bản cũ nhiều dòng → nhiều đoạn; xuống dòng cứng được giữ', () => {
    assert.deepEqual(descriptionToPdf(''), []); assert.deepEqual(descriptionToPdf('<p></p>'), []); assert.equal(descriptionToPdf('a\nb\nc').length, 3);
    assert.match(flat(richToPdf('<p>x<br>y</p>')), /"text":"\\n"/); assert.equal(parseHtml('<p>a<br>b</p>').length, 1);
  });
});
