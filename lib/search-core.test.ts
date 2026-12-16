import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { cleanQuery, fold, score } from './search-core';

describe('tìm kiếm', () => {
  it('bỏ dấu, không phân biệt hoa thường', () => { assert.equal(fold('Nguyễn Đức'), 'nguyen duc'); assert.ok(score('nguyen duc', 'KH0001', 'Nguyễn Đức Thắng') > 0); assert.ok(score('NGUYỄN', 'KH1', 'Công ty Nguyễn') > 0); });
  it('mọi từ khóa phải khớp (AND), có thể ở các trường khác nhau', () => { assert.equal(score('seo vina', 'HD1', 'Hợp đồng SEO', ['Công ty Vina']), 1); assert.equal(score('seo xyz', 'HD1', 'Hợp đồng SEO', ['Công ty Vina']), 0); });
  it('xếp hạng: mã trùng > mã bắt đầu > tiêu đề bắt đầu > còn lại', () => { assert.equal(score('hd1', 'HD1', 'x'), 4); assert.equal(score('hd', 'HD1', 'x'), 3); assert.equal(score('seo', 'HD1', 'SEO web'), 2); assert.equal(score('web', 'HD1', 'SEO web'), 1); });
  it('chuỗi rỗng không khớp gì; làm sạch độ dài', () => { assert.equal(score('  ', 'a', 'b'), 0); assert.equal(cleanQuery('x'.repeat(200)).length, 80); assert.equal(cleanQuery(5), ''); });
});
