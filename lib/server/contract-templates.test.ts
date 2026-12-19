// Mẫu hợp đồng tùy chỉnh trên Firestore giả: phân quyền quản lý mẫu, phiên bản, tạo/sửa hợp đồng từ mẫu (bản chụp mẫu), số hợp đồng, kế hoạch thu.
import { beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDb } from './testing/fake-firestore';
import type { Ctx } from './auth';
import { HttpError } from './errors';

let fake = new FakeDb();
mock.module('./firebase-admin', { namedExports: { adminDb: () => fake, adminAuth: () => { throw new Error('không dùng'); } } });
let T: typeof import('./contract-templates'), K: typeof import('./contracts');
const ctx = (uid: string, role: string, departmentId: string | null = null, org = 'org1'): Ctx => ({ uid, name: `Tên ${uid}`, role, orgId: org, departmentId, branchId: 'b1' });
const dir = ctx('dir', 'director'), salesA = ctx('salesA', 'sales', 'dA'), cs = ctx('cs', 'customer_service'), other = ctx('x', 'director', null, 'org2');
const fails = (p: Promise<unknown>, status: number, code?: string) => assert.rejects(p, (e: unknown) => e instanceof HttpError && e.status === status && (!code || e.code === code));
let n = 0; const rid = () => `req-${String(++n).padStart(16, '0')}`;
const tplIn = (o: Record<string, unknown> = {}) => ({ name: 'Hợp đồng logo', code: 'HĐDV-LOGO', docTitle: 'HỢP ĐỒNG LOGO', description: 'd', preamble: '', intro: '', valueKey: 'gt', endKey: 'han',
  fields: [{ key: 'gt', label: 'Giá trị', type: 'money', required: true }, { key: 'han', label: 'Hạn', type: 'date', required: false }, { key: 'so', label: 'Số PA', type: 'number', required: true }],
  payment: { enabled: true, installments: [{ percent: 50, condition: 'khi ký' }, { percent: 50, condition: 'khi nghiệm thu' }] },
  sections: [{ title: 'ĐIỀU 1', body: '1. {{so}} phương án. Giá {{gia_tri}}\n{{lich_thanh_toan}}', appendix: false }], ...o });
const A = { companyName: 'Cty A', taxCode: '031', address: 'HCM', representativeName: 'Nguyễn Văn An', representativePosition: 'GĐ', phone: '09' };
const B = { companyName: 'Cty B', taxCode: '010', address: 'HN', representativeName: 'Lê B', representativePosition: 'GĐ' };
const docIn = (o: Record<string, unknown> = {}) => ({ contractNumber: '150126NVA/HĐDV-LOGO/11111', signDate: '2026-01-15', partyA: A, partyB: B, values: { gt: 12_000_000, so: 3, han: '2026-04-01' }, ...o });
const row = (id: string) => fake.data.get(`contracts/${id}`)!;
const mk = async (o: Record<string, unknown> = {}) => (await T.saveTemplate(dir, null, { template: tplIn(o) })).id;
const create = (c: Ctx, tid: string, doc: unknown = docIn(), extra: Record<string, unknown> = {}) => K.createDocContract(c, { requestId: rid(), docKind: 'custom', templateId: tid, doc, customerId: 'c1', ...extra });

beforeEach(async () => {
  fake = new FakeDb(); T = await import('./contract-templates'); K = await import('./contracts');
  fake.data.set('companyProfile/org1', { name: B.companyName, taxCode: B.taxCode, address: B.address, representativeName: B.representativeName, representativePosition: B.representativePosition });
  fake.data.set('customers/c1', { organizationId: 'org1', ownerUid: 'salesA', departmentId: 'dA', code: 'KH001', name: 'Cty A', deletedAt: null });
});

describe('quản lý mẫu', () => {
  it('chỉ Giám đốc/Quản trị tạo, sửa, ngừng dùng; nhân viên chỉ thấy mẫu đang dùng', async () => {
    await fails(T.saveTemplate(salesA, null, { template: tplIn() }), 403); const id = await mk();
    await fails(T.setTemplateStatus(salesA, id, 'archived'), 403);
    assert.equal((await T.listTemplates(salesA)).items.length, 1); await T.setTemplateStatus(dir, id, 'archived');
    assert.equal((await T.listTemplates(salesA)).items.length, 0); assert.equal((await T.listTemplates(dir)).items.length, 1);
    await fails(T.getTemplate(salesA, id), 404); await fails(T.listTemplates(cs), 403);
  });
  it('mã loại không trùng; sửa tăng phiên bản và chặn ghi đè khi lệch phiên bản; tổ chức khác không thấy', async () => {
    const id = await mk(); await fails(T.saveTemplate(dir, null, { template: tplIn() }), 409, 'duplicate-code');
    await T.saveTemplate(dir, id, { template: tplIn({ name: 'Logo v2' }), version: 1 }); assert.equal((await T.getTemplate(dir, id)).template.version, 2);
    await fails(T.saveTemplate(dir, id, { template: tplIn(), version: 1 }), 409, 'conflict');
    await fails(T.getTemplate(other, id), 404); assert.equal((await T.listTemplates(other)).items.length, 0);
  });
  it('mẫu sai bị từ chối ở máy chủ', async () => { await fails(T.saveTemplate(dir, null, { template: tplIn({ valueKey: 'so' }) }), 400); });
  it('xem thử PDF chỉ dành cho người quản lý mẫu và kiểm tra mẫu', async () => { await fails(T.previewTemplatePdf(salesA, { template: tplIn() }), 403); await fails(T.previewTemplatePdf(dir, { template: tplIn({ valueKey: 'so' }) }), 400); });
});

describe('nhật ký & khôi phục phiên bản', () => {
  it('ghi nhật ký tạo/sửa/ngừng dùng kèm tóm tắt thay đổi; chỉ người quản lý xem được', async () => {
    const id = await mk(); await T.saveTemplate(dir, id, { template: tplIn({ name: 'Logo v2', sections: [{ title: 'ĐIỀU 1', body: '1. Nội dung mới {{so}}', appendix: false }] }), version: 1 });
    await T.setTemplateStatus(dir, id, 'archived'); await T.setTemplateStatus(dir, id, 'archived');
    const h = (await T.listTemplateHistory(dir, id)).items; assert.deepEqual(h.map(x => x.action).sort(), ['archive', 'create', 'update']);
    const up = h.find(x => x.action === 'update')!; assert.equal(up.version, 2); assert.ok(up.changes.includes('Đổi Tên mẫu') && up.changes.includes('Sửa nội dung “ĐIỀU 1”'), up.changes.join('|'));
    assert.equal(up.byName, 'Tên dir'); await fails(T.listTemplateHistory(salesA, id), 403); await fails(T.listTemplateHistory(other, id), 404);
  });
  it('khôi phục tạo phiên bản mới có nội dung cũ, giữ lịch sử, không đổi hợp đồng đã tạo', async () => {
    const id = await mk(), { id: cid } = await create(salesA, id);
    await T.saveTemplate(dir, id, { template: tplIn({ name: 'Logo v2' }), version: 1 });
    const r = await T.restoreTemplateVersion(dir, id, 1); assert.equal(r.version, 3);
    const cur = (await T.getTemplate(dir, id)).template; assert.equal(cur.name, 'Hợp đồng logo'); assert.equal(cur.version, 3);
    const h = (await T.listTemplateHistory(dir, id)).items; assert.equal(h.length, 3); assert.ok(h.some(x => x.action === 'restore' && x.version === 3));
    assert.equal((row(cid).doc as { template: { name: string } }).template.name, 'Hợp đồng logo');
    await fails(T.restoreTemplateVersion(dir, id, 9), 404); await fails(T.restoreTemplateVersion(dir, id, 'x'), 400); await fails(T.restoreTemplateVersion(salesA, id, 1), 403);
  });
  it('không khôi phục nếu mã loại cũ đã bị mẫu khác dùng', async () => {
    const a = await mk(); await T.saveTemplate(dir, a, { template: tplIn({ code: 'MA-MOI' }), version: 1 }); await mk({ name: 'Mẫu khác' });
    await fails(T.restoreTemplateVersion(dir, a, 1), 409, 'duplicate-code');
  });
});

describe('hợp đồng từ mẫu', () => {
  it('tạo: giá trị/ngày suy ra, docKind custom, bản chụp mẫu, mã HD, dự thảo', async () => {
    const tid = await mk(), { id } = await create(salesA, tid), d = row(id);
    assert.deepEqual([d.code, d.status, d.docKind, d.value, d.startDate, d.endDate, d.ownerUid], ['HD00001', 'draft', 'custom', 12_000_000, '2026-01-15', '2026-04-01', 'salesA']);
    const doc = d.doc as { template: { code: string }; templateId: string; templateVersion: number }; assert.deepEqual([doc.template.code, doc.templateId, doc.templateVersion], ['HĐDV-LOGO', tid, 1]);
  });
  it('sửa mẫu sau đó KHÔNG đổi hợp đồng đã tạo; sửa hợp đồng nháp vẫn theo bản chụp cũ', async () => {
    const tid = await mk(), { id } = await create(salesA, tid);
    await T.saveTemplate(dir, tid, { template: tplIn({ name: 'Logo v2', fields: [{ key: 'gt', label: 'Giá trị', type: 'money', required: true }, { key: 'so', label: 'Số PA', type: 'number', required: true }, { key: 'moi', label: 'Mới', type: 'text', required: true }], endKey: '' }), version: 1 });
    assert.equal((row(id).doc as { template: { name: string } }).template.name, 'Hợp đồng logo');
    await K.updateDocContract(salesA, id, { version: 1, doc: docIn({ values: { gt: 20_000_000, so: 2 } }) }); const d = row(id);
    assert.equal(d.value, 20_000_000); assert.equal(d.endDate, '2027-01-15'); assert.equal((d.doc as { templateVersion: number }).templateVersion, 1);
  });
  it('từ chối: mẫu đã ngừng dùng, mẫu không tồn tại/khác tổ chức, dữ liệu thiếu', async () => {
    const tid = await mk(); await fails(create(salesA, 'tpl_khong_co'), 404); await fails(create(salesA, ''), 400);
    await fails(create(salesA, tid, docIn({ values: { gt: 1000 } })), 400);
    await T.setTemplateStatus(dir, tid, 'archived'); await fails(create(salesA, tid), 409, 'archived');
  });
  it('trùng số hợp đồng bị chặn; gửi lại cùng requestId không tạo hai lần', async () => {
    const tid = await mk(); await create(salesA, tid); await fails(create(salesA, tid), 409, 'duplicate-number');
    const r = rid(), body = { requestId: r, docKind: 'custom', templateId: tid, doc: docIn({ contractNumber: '150126NVA/HĐDV-LOGO/22222' }), customerId: 'c1' };
    const a = await K.createDocContract(salesA, body), b = await K.createDocContract(salesA, body); assert.equal(a.id, b.id); assert.equal(b.duplicate, true);
  });
  it('gợi ý số hợp đồng theo mã loại của mẫu', async () => {
    const tid = await mk(); const r = await K.nextDocNumber(salesA, 'custom', '2026-01-15', 'Nguyễn Văn An', tid); assert.match(r.number, /^150126NVA\/HĐDV-LOGO\/\d{5}$/);
    await fails(K.nextDocNumber(salesA, 'custom', '2026-01-15', 'A', 'khong-co'), 404);
  });
});
