import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { availableVars, bodyLines, fill, parseCustomContract, parseTemplate, sampleDoc, varMap, type ContractTemplate } from './core';
import { buildCustomDocDefinition } from './pdf';

const tpl = (o: Record<string, unknown> = {}) => ({
  name: 'Hợp đồng thiết kế logo', code: 'hđdv-logo', docTitle: 'Hợp đồng dịch vụ thiết kế logo', description: '', preamble: 'Căn cứ A;\nCăn cứ B.', intro: 'Hai bên thống nhất:',
  fields: [{ key: 'gia_tri_hd', label: 'Giá trị', type: 'money', required: true }, { key: 'so_phuong_an', label: 'Số phương án', type: 'number', required: true }, { key: 'han', label: 'Hạn bàn giao', type: 'date', required: false }, { key: 'goi', label: 'Gói', type: 'select', required: true, options: ['Cơ bản', 'Cao cấp'] }],
  valueKey: 'gia_tri_hd', endKey: 'han', payment: { enabled: true, installments: [{ percent: 50, condition: 'khi ký' }, { percent: 50, condition: 'khi nghiệm thu' }] },
  sections: [{ title: 'ĐIỀU 1. NỘI DUNG', body: '1. Thiết kế {{so_phuong_an}} phương án gói {{goi}}.\n2. Giá trị: {{gia_tri}} VNĐ ({{gia_tri_chu}}) – {{gia_tri_hd_chu}}.\n- Ý gạch đầu dòng\na. Mục chữ\n## Tiêu đề nhỏ', appendix: false },
    { title: 'ĐIỀU 2. THANH TOÁN', body: '{{lich_thanh_toan}}\nHạn: {{han}}', appendix: false }, { title: 'PHỤ LỤC 01', body: 'Bên A: {{ben_a.ten}}', appendix: true }], ...o });
const ok = (o: Record<string, unknown> = {}) => { const r = parseTemplate(tpl(o)); if (!r.ok) throw new Error(r.error); return r.value; };
const A = { companyName: 'Cty A', taxCode: '031', address: 'HCM', representativeName: 'Nguyễn Văn An', representativePosition: 'GĐ', phone: '09' };
const B = { companyName: 'Cty B', taxCode: '010', address: 'HN', representativeName: 'Lê B', representativePosition: 'GĐ', hotline: '19', email: 'b@b.vn' };
const body = (o: Record<string, unknown> = {}) => ({ contractNumber: '150126NVA/HĐDV-LOGO/12345', signDate: '2026-01-15', partyA: A, partyB: B, values: { gia_tri_hd: '12000000', so_phuong_an: '3', goi: 'Cao cấp' }, ...o });

describe('parseTemplate', () => {
  it('chuẩn hóa mã loại, chấp nhận mẫu hợp lệ', () => { const t = ok(); assert.equal(t.code, 'HĐDV-LOGO'); assert.equal(t.fields.length, 4); });
  it('từ chối biến không tồn tại, mã trùng, mã bị hệ thống dùng', () => {
    assert.ok(!parseTemplate(tpl({ sections: [{ title: 'ĐIỀU 1', body: '{{khong_co}}', appendix: false }] })).ok);
    assert.ok(!parseTemplate(tpl({ fields: [{ key: 'a', label: 'A', type: 'money', required: true }, { key: 'a', label: 'B', type: 'text' }], valueKey: 'a' })).ok);
    assert.ok(!parseTemplate(tpl({ fields: [{ key: 'gia_tri', label: 'A', type: 'money', required: true }], valueKey: 'gia_tri' })).ok);
  });
  it('bắt buộc có trường giá trị kiểu tiền; trường kết thúc phải là ngày; select cần ≥2 lựa chọn', () => {
    assert.ok(!parseTemplate(tpl({ valueKey: 'so_phuong_an' })).ok); assert.ok(!parseTemplate(tpl({ valueKey: '' })).ok); assert.ok(!parseTemplate(tpl({ endKey: 'goi' })).ok);
    assert.ok(!parseTemplate(tpl({ fields: [{ key: 'gia_tri_hd', label: 'G', type: 'money' }, { key: 'x', label: 'X', type: 'select', options: ['1'] }] })).ok);
  });
  it('cần ít nhất 1 điều khoản, điều khoản phải có tiêu đề; tắt thanh toán thì không dùng {{lich_thanh_toan}}', () => {
    assert.ok(!parseTemplate(tpl({ sections: [] })).ok); assert.ok(!parseTemplate(tpl({ sections: [{ title: '', body: 'x', appendix: false }] })).ok);
    assert.ok(!parseTemplate(tpl({ payment: { enabled: false } })).ok);
  });
  it('biến _chu chỉ có với trường tiền', () => { const v = availableVars(ok().fields); assert.ok(v.includes('gia_tri_hd_chu') && !v.includes('so_phuong_an_chu')); });
});

describe('parseCustomContract', () => {
  const t = ok(), ref = { id: 'tpl1', version: 3 };
  it('hợp lệ → giá trị, ngày kết thúc theo trường, bản chụp mẫu', () => {
    const r = parseCustomContract(t, ref, body({ values: { gia_tri_hd: '12.000.000', so_phuong_an: '3', goi: 'Cơ bản', han: '2026-03-01' } })); assert.ok(r.ok);
    if (r.ok) { assert.equal(r.value.value, 12_000_000); assert.equal(r.value.endDate, '2026-03-01'); assert.equal(r.value.data.templateVersion, 3); assert.equal(r.value.data.template.code, 'HĐDV-LOGO'); assert.equal(r.value.data.installments?.length, 2); }
  });
  it('không có trường kết thúc → ký + 12 tháng', () => { const r = parseCustomContract(t, ref, body()); assert.ok(r.ok && r.value.endDate === '2027-01-15'); });
  it('từ chối: thiếu trường bắt buộc, select sai, tiền âm/0, số hợp đồng còn dấu ...., ngày kết thúc trước ngày ký', () => {
    assert.ok(!parseCustomContract(t, ref, body({ values: { gia_tri_hd: '1', goi: 'Cơ bản' } })).ok);
    assert.ok(!parseCustomContract(t, ref, body({ values: { gia_tri_hd: '1000', so_phuong_an: '1', goi: 'Khác' } })).ok);
    assert.ok(!parseCustomContract(t, ref, body({ values: { gia_tri_hd: '0', so_phuong_an: '1', goi: 'Cơ bản' } })).ok);
    assert.ok(!parseCustomContract(t, ref, body({ contractNumber: '150126NVA/X/....' })).ok);
    assert.ok(!parseCustomContract(t, ref, body({ values: { gia_tri_hd: '1000', so_phuong_an: '1', goi: 'Cơ bản', han: '2025-01-01' } })).ok);
  });
  it('thanh toán: đợt không hợp lệ bị từ chối', () => { assert.ok(!parseCustomContract(t, ref, body({ installments: [] })).ok); assert.ok(!parseCustomContract(t, ref, body({ installments: [{ percent: 100, condition: 'a' }, { percent: 0, condition: 'b' }] })).ok); });
});

describe('thay biến & dựng PDF', () => {
  const doc = () => { const r = parseCustomContract(ok(), { id: 't', version: 1 }, body({ values: { gia_tri_hd: '12000000', so_phuong_an: '3', goi: 'Cao cấp' } })); assert.ok(r.ok); return r.ok ? r.value.data : (null as never); };
  it('varMap: tiền, chữ, ngày, bên A', () => { const m = varMap(doc()); assert.equal(m.gia_tri, '12.000.000'); assert.match(m.gia_tri_chu, /mười hai triệu/i); assert.equal(m.gia_tri_hd_chu, m.gia_tri_chu); assert.equal(m['ben_a.ten'], 'Cty A'); assert.equal(m.ngay_ky_ngan, '15/01/2026'); });
  it('biến rỗng hiện …… ', () => assert.equal(fill('Hạn: {{han}}', { han: '' }), 'Hạn: ………'));
  it('bodyLines: phân loại dòng và bung lịch thanh toán', () => {
    const d = doc(), l = bodyLines(ok().sections[0].body, d); assert.deepEqual(l.map(x => x.kind), ['num', 'num', 'bullet', 'letter', 'sub']);
    const p = bodyLines('{{lich_thanh_toan}}', d); assert.equal(p.length, 2); assert.match(p[0].text, /Đợt 1: 50%.*6\.000\.000/); assert.match(p[1].text, /Đợt 2: 50%/);
  });
  it('PDF: có khối chữ ký, phụ lục sang trang mới sau chữ ký, không còn {{ }}', () => {
    const def = buildCustomDocDefinition(doc()) as { content: Record<string, unknown>[] }, c = def.content, sig = c.findIndex(x => x.id === 'sig-block'), ap = c.findIndex(x => x.pageBreak === 'before');
    assert.ok(sig > 0 && ap > sig); assert.ok(!JSON.stringify(def).includes('{{'));
    assert.match(JSON.stringify(c[0]), /CỘNG HÒA/); assert.ok(JSON.stringify(def).includes('150126NVA/HĐDV-LOGO/12345'));
  });
  it('sampleDoc dựng được PDF cho mọi kiểu trường', () => { const t = ok() as ContractTemplate; assert.ok(JSON.stringify(buildCustomDocDefinition(sampleDoc(t))).length > 500); });
});
