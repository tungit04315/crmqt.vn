import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeLine, computeQuotation, parseQuotation } from './quotation-core';

const base = { customerId: 'c1', title: 'BG', issueDate: '2026-12-01', validUntil: '2026-12-31', paymentTerms: '', notes: '' };
const item = (extra: Record<string, unknown> = {}) => ({ name: 'SEO', description: '', unit: 'gói', quantity: 2, unitPrice: 5_000_000, discountPercent: 0, taxRate: 10, ...extra });
describe('quotation-core: chiết khấu theo số tiền (chính sách)', () => {
  it('tính theo %, theo số tiền, và không vượt thành tiền', () => {
    assert.equal(computeLine({ quantity: 2, unitPrice: 5_000_000, discountPercent: 10, taxRate: 10 }).discount, 1_000_000);
    const a = computeLine({ quantity: 2, unitPrice: 5_000_000, discountPercent: 10, taxRate: 10, discountAmount: 3_000_000 }); // số tiền ưu tiên hơn %
    assert.equal(a.discount, 3_000_000); assert.equal(a.net, 7_000_000); assert.equal(a.tax, 700_000); assert.equal(a.total, 7_700_000);
    assert.equal(computeLine({ quantity: 1, unitPrice: 100, discountPercent: 0, taxRate: 0, discountAmount: 999 }).net, 0);
  });
  it('tổng báo giá cộng đúng khi trộn hai kiểu chiết khấu', () => {
    const t = computeQuotation([{ ...item(), productId: null, discountAmount: 3_000_000, policyCode: 'CK001' }, { ...item({ discountPercent: 5 }), productId: null }]).totals;
    assert.equal(t.subtotal, 20_000_000); assert.equal(t.discountTotal, 3_000_000 + 500_000);
  });
  it('kiểm tra đầu vào: giữ số tiền + mã chính sách, bỏ % khi có số tiền, chặn giá trị sai', () => {
    const ok = parseQuotation({ ...base, items: [item({ discountPercent: 10, discountAmount: 3_000_000, policyCode: ' CK001 ' })] }, '2026-12-01');
    assert.ok(ok.ok); if (ok.ok) { const i = ok.value.items[0]; assert.equal(i.discountAmount, 3_000_000); assert.equal(i.discountPercent, 0); assert.equal(i.policyCode, 'CK001'); }
    const plain = parseQuotation({ ...base, items: [item({ discountPercent: 7 })] }, '2026-12-01'); assert.ok(plain.ok); if (plain.ok) { assert.equal(plain.value.items[0].discountAmount, undefined); assert.equal(plain.value.items[0].discountPercent, 7); }
    for (const bad of [{ discountAmount: -1 }, { discountAmount: 1.5 }, { discountAmount: 10_000_001 }, { discountAmount: 1, policyCode: '<b>' }]) assert.equal(parseQuotation({ ...base, items: [item(bad)] }, '2026-12-01').ok, false);
  });
  it('mô tả soạn thảo: làm sạch HTML, giữ định dạng, rỗng → rỗng, quá dài → lỗi; văn bản thuần cũ giữ nguyên', () => {
    const r = parseQuotation({ ...base, items: [item({ description: '<p onclick="x()"><strong>Audit</strong></p><script>1</script><ul><li><p>✓ A</p></li></ul>' })] }, '2026-12-01');
    assert.ok(r.ok); if (r.ok) { const d = r.value.items[0].description; assert.match(d, /<strong>Audit<\/strong>/); assert.match(d, /<ul>/); assert.doesNotMatch(d, /onclick|script/); }
    const e = parseQuotation({ ...base, items: [item({ description: '<p></p>' })] }, '2026-12-01'); assert.ok(e.ok); if (e.ok) assert.equal(e.value.items[0].description, '');
    const old = parseQuotation({ ...base, items: [item({ description: 'Dòng 1\nDòng 2' })] }, '2026-12-01'); assert.ok(old.ok); if (old.ok) assert.equal(old.value.items[0].description, 'Dòng 1\nDòng 2');
    assert.equal(parseQuotation({ ...base, items: [item({ description: `<p>${'a'.repeat(4100)}</p>` })] }, '2026-12-01').ok, false);
  });
});
