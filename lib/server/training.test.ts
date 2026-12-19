import { beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDb } from './testing/fake-firestore';
import type { Ctx } from './auth';
import { HttpError } from './errors';

let fake: FakeDb;
mock.module('./firebase-admin', { namedExports: { adminDb: () => fake, adminAuth: () => { throw new Error('không dùng'); } } });
let T: typeof import('./training');

const ctx = (uid: string, role: string, org = 'org1'): Ctx => ({ uid, name: `Tên ${uid}`, role, orgId: org, departmentId: null, branchId: null });
const dir = ctx('dir', 'director'), sales = ctx('sales1', 'sales'), sales2 = ctx('sales2', 'sales'), acc = ctx('acc1', 'accountant'), other = ctx('x', 'director', 'org2');
let n = 0; const rid = () => `req-${String(++n).padStart(16, '0')}`;
const fails = (p: Promise<unknown>, status: number, code?: string) => assert.rejects(p, (e: unknown) => e instanceof HttpError && e.status === status && (!code || e.code === code));
const docIn = (cat: string, extra: Record<string, unknown> = {}) => ({ requestId: rid(), title: 'Kịch bản gọi lần 1', summary: 'Mở đầu cuộc gọi', categoryId: cat, tags: ['Gọi điện'], status: 'published', html: '<p>Xin chào <b>anh</b></p>', ...extra });
let cat: string;

beforeEach(async () => {
  fake = new FakeDb(); T = await import('./training');
  cat = (await T.listTraining(dir)).categories[2].id; // “Kịch bản gọi điện”
});

describe('danh mục', () => {
  it('lần đầu có 5 danh mục mặc định theo thứ tự; thêm mới ai cũng làm được, chặn trùng tên (không dấu)', async () => {
    const l = await T.listTraining(sales); assert.deepEqual(l.categories.map(x => x.name), ['Tài liệu sản phẩm', 'Tài liệu dịch vụ', 'Kịch bản gọi điện', 'Kịch bản tư vấn', 'Quy trình tư vấn dịch vụ']);
    await T.createTrainingCategory(sales, { name: 'Xử lý từ chối' }); assert.equal((await T.listTraining(sales)).categories.length, 6);
    await fails(T.createTrainingCategory(sales2, { name: 'xu ly tu choi' }), 409, 'exists'); await fails(T.createTrainingCategory(sales, { name: ' ' }), 400);
  });
  it('đổi tên / xóa chỉ Quản trị viên-Giám đốc; không xóa danh mục còn tài liệu; tổ chức khác không thấy', async () => {
    const id = (await T.createTrainingCategory(sales, { name: 'Mới' })).id;
    await fails(T.renameTrainingCategory(sales, id, { name: 'Đổi' }), 403); await T.renameTrainingCategory(dir, id, { name: 'Đổi' });
    await T.createTrainingDoc(sales, docIn(id)); await fails(T.deleteTrainingCategory(dir, id), 409, 'in-use'); await fails(T.deleteTrainingCategory(sales, cat), 403);
    await fails(T.renameTrainingCategory(other, id, { name: 'X' }), 404);
    const id2 = (await T.createTrainingCategory(dir, { name: 'Trống' })).id; await T.deleteTrainingCategory(dir, id2);
  });
});

describe('tài liệu', () => {
  it('ai cũng tạo được (kể cả Kế toán); HTML được làm sạch; gửi lại cùng mã yêu cầu không tạo hai lần; danh mục sai → 400', async () => {
    const r = rid(), a = await T.createTrainingDoc(acc, docIn(cat, { requestId: r, html: '<p>ok</p><script>alert(1)</script><img src=x onerror=a()>' })), b = await T.createTrainingDoc(acc, docIn(cat, { requestId: r }));
    assert.equal(a.id, b.id); assert.equal(b.duplicate, true);
    const d = await T.getTrainingDoc(acc, a.id); assert.equal(d.html, '<p>ok</p>'); assert.equal(d.authorName, 'Tên acc1'); assert.equal(d.categoryName, 'Kịch bản gọi điện');
    await fails(T.createTrainingDoc(sales, docIn('khong-co')), 400); await fails(T.createTrainingDoc(sales, { ...docIn(cat), requestId: 'x' }), 400);
  });
  it('bản nháp chỉ tác giả và Giám đốc thấy; xuất bản thì mọi người thấy; không thấy tài liệu tổ chức khác', async () => {
    const dr = (await T.createTrainingDoc(sales, docIn(cat, { status: 'draft' }))).id, pub = (await T.createTrainingDoc(sales, docIn(cat))).id;
    assert.equal((await T.listTraining(sales2)).items.length, 1); assert.equal((await T.listTraining(sales)).items.length, 2); assert.equal((await T.listTraining(dir)).items.length, 2);
    await fails(T.getTrainingDoc(sales2, dr), 404); await T.getTrainingDoc(sales2, pub); await fails(T.getTrainingDoc(other, pub), 404);
  });
  it('người khác sửa được tài liệu thường; kiểm tra phiên bản chống ghi đè (409)', async () => {
    const id = (await T.createTrainingDoc(sales, docIn(cat))).id;
    await T.updateTrainingDoc(sales2, id, { ...docIn(cat), title: 'Đã sửa', version: 1 }); const d = await T.getTrainingDoc(sales, id); assert.deepEqual([d.title, d.version, d.updatedByName], ['Đã sửa', 2, 'Tên sales2']);
    await fails(T.updateTrainingDoc(sales, id, { ...docIn(cat), version: 1 }), 409, 'conflict'); await fails(T.updateTrainingDoc(sales, id, docIn(cat)), 400);
  });
  it('tài liệu KHÓA: chỉ Quản trị viên/Giám đốc sửa và xóa; người thường không tự khóa/mở khóa', async () => {
    const mine = (await T.createTrainingDoc(sales, docIn(cat, { locked: true }))).id; assert.equal((await T.getTrainingDoc(sales, mine)).locked, false); // người thường gửi locked=true bị bỏ
    const id = (await T.createTrainingDoc(dir, docIn(cat, { locked: true }))).id, d = await T.getTrainingDoc(sales, id);
    assert.deepEqual([d.locked, d.can.edit, d.can.remove], [true, false, false]);
    await fails(T.updateTrainingDoc(sales, id, { ...docIn(cat), version: 1 }), 403); await fails(T.deleteTrainingDoc(sales, id), 403);
    await T.updateTrainingDoc(dir, id, { ...docIn(cat), title: 'Chính thức', version: 1, locked: true }); assert.equal((await T.getTrainingDoc(sales, id)).title, 'Chính thức');
    await T.updateTrainingDoc(dir, id, { ...docIn(cat), version: 2, locked: false }); await T.updateTrainingDoc(sales, id, { ...docIn(cat), version: 3, locked: true }); assert.equal((await T.getTrainingDoc(sales, id)).locked, false);
  });
  it('xóa: tác giả hoặc quản trị; xóa mềm nên không còn trong danh sách', async () => {
    const id = (await T.createTrainingDoc(sales, docIn(cat))).id;
    await fails(T.deleteTrainingDoc(sales2, id), 403); await T.deleteTrainingDoc(sales, id); assert.equal((await T.listTraining(dir)).items.length, 0); await fails(T.getTrainingDoc(dir, id), 404);
  });
  it('tìm kiếm không dấu theo tiêu đề/nội dung/thẻ; lọc theo danh mục, thẻ, “của tôi”', async () => {
    await T.createTrainingDoc(sales, docIn(cat, { title: 'Quy trình đặt lịch', tags: ['Lịch hẹn'], html: '<p>Chốt lịch hẹn với khách</p>' })); await T.createTrainingDoc(sales2, docIn(cat, { title: 'Bảng giá', tags: ['Giá'], html: '<p>Gói cơ bản</p>' }));
    const q = (f: Parameters<typeof T.listTraining>[1], c = dir) => T.listTraining(c, f).then(r => r.items.map(i => i.title));
    assert.deepEqual(await q({ q: 'dat lich' }), ['Quy trình đặt lịch']); assert.deepEqual(await q({ q: 'goi co ban' }), ['Bảng giá']); assert.deepEqual(await q({ tag: 'giá' }), ['Bảng giá']);
    assert.deepEqual(await q({ mine: true }, sales2), ['Bảng giá']); assert.equal((await q({ cat: 'khac' })).length, 0);
  });
});

describe('đợt 2: lịch sử, ghim, đã đọc', () => {
  it('mỗi lần sửa lưu bản cũ vào lịch sử; xem được bản cũ; khôi phục tạo phiên bản mới, giữ lịch sử', async () => {
    const id = (await T.createTrainingDoc(sales, docIn(cat, { title: 'Bản 1', html: '<p>Nội dung 1</p>' }))).id;
    await T.updateTrainingDoc(sales2, id, { ...docIn(cat), title: 'Bản 2', html: '<p>Nội dung 2</p>', version: 1 }); await T.updateTrainingDoc(sales, id, { ...docIn(cat), title: 'Bản 3', html: '<p>Nội dung 3</p>', version: 2 });
    const h = await T.listTrainingHistory(sales, id); assert.deepEqual(h.items.map(x => [x.version, x.title, x.savedByName]), [[2, 'Bản 2', 'Tên sales2'], [1, 'Bản 1', 'Tên sales1']]); assert.equal(h.current, 3);
    assert.equal((await T.getTrainingHistoryVersion(sales, id, 1)).html, '<p>Nội dung 1</p>'); await fails(T.getTrainingHistoryVersion(sales, id, 9), 404); await fails(T.listTrainingHistory(other, id), 404);
    await T.restoreTrainingVersion(sales2, id, 1, { version: 3 }); const d = await T.getTrainingDoc(sales, id);
    assert.deepEqual([d.title, d.html, d.version], ['Bản 1', '<p>Nội dung 1</p>', 4]); assert.equal((await T.listTrainingHistory(sales, id)).items.length, 3);
    await fails(T.restoreTrainingVersion(sales, id, 1, { version: 3 }), 409, 'conflict'); await fails(T.restoreTrainingVersion(sales, id, 1, {}), 400);
  });
  it('khôi phục tài liệu khóa: chỉ Quản trị viên/Giám đốc; giữ nguyên trạng thái khóa', async () => {
    const id = (await T.createTrainingDoc(dir, docIn(cat, { locked: true, html: '<p>A</p>' }))).id; await T.updateTrainingDoc(dir, id, { ...docIn(cat), locked: true, html: '<p>B</p>', version: 1 });
    await fails(T.restoreTrainingVersion(sales, id, 1, { version: 2 }), 403); await T.restoreTrainingVersion(dir, id, 1, { version: 2 }); const d = await T.getTrainingDoc(sales, id); assert.deepEqual([d.html, d.locked], ['<p>A</p>', true]);
  });
  it('ghim: chỉ Quản trị viên/Giám đốc, chỉ tài liệu đã xuất bản; tài liệu ghim lên đầu danh sách', async () => {
    const a = (await T.createTrainingDoc(sales, docIn(cat, { title: 'A' }))).id, b = (await T.createTrainingDoc(sales, docIn(cat, { title: 'B' }))).id, dr = (await T.createTrainingDoc(dir, docIn(cat, { status: 'draft' }))).id;
    await fails(T.pinTrainingDoc(sales, a, { pinned: true }), 403); await fails(T.pinTrainingDoc(dir, dr, { pinned: true }), 409, 'draft');
    await T.pinTrainingDoc(dir, a, { pinned: true }); assert.equal((await T.listTraining(sales)).items[0].id, a); assert.equal((await T.getTrainingDoc(sales2, a)).pinned, true);
    await T.pinTrainingDoc(dir, a, { pinned: false }); assert.equal((await T.listTraining(sales)).items.some(i => i.pinned), false); void b;
  });
  it('đã đọc: chưa đọc → đã đọc → “đã cập nhật” khi có bản mới; tác giả và bản nháp luôn tính là đã đọc', async () => {
    const id = (await T.createTrainingDoc(sales, docIn(cat))).id, st = async (c: Ctx) => (await T.listTraining(c)).items.find(i => i.id === id)!.read;
    assert.deepEqual([await st(sales), await st(sales2)], ['read', 'unread']); await T.markTrainingRead(sales2, id); assert.equal(await st(sales2), 'read'); assert.equal((await T.getTrainingDoc(sales2, id)).read, 'read');
    await T.updateTrainingDoc(sales, id, { ...docIn(cat), version: 1 }); assert.equal(await st(sales2), 'updated'); await T.markTrainingRead(sales2, id); assert.equal(await st(sales2), 'read');
    const dr = (await T.createTrainingDoc(sales, docIn(cat, { status: 'draft' }))).id; await T.markTrainingRead(sales, dr); assert.equal(fake.docsIn('trainingReads').length, 1); // bản nháp không ghi nhận lượt đọc
  });
  it('người đã đọc / chưa đọc: chỉ Quản trị viên/Giám đốc xem; chưa đọc = nhân viên đang hoạt động chưa đọc bản hiện tại (trừ tác giả)', async () => {
    for (const [u, name, status] of [['sales1', 'An', 'active'], ['sales2', 'Bình', 'active'], ['acc1', 'Cúc', 'active'], ['gone', 'Dũng', 'disabled']]) fake.data.set(`users/${u}`, { organizationId: 'org1', displayName: name, status });
    const id = (await T.createTrainingDoc(sales, docIn(cat))).id; await T.markTrainingRead(sales2, id);
    await fails(T.trainingReaders(sales, id), 403); let r = await T.trainingReaders(dir, id);
    assert.deepEqual(r.readers.map(x => [x.name, x.current]), [['Tên sales2', true]]); assert.deepEqual(r.pending.map(x => x.name), ['Cúc']);
    await T.updateTrainingDoc(sales, id, { ...docIn(cat), version: 1 }); r = await T.trainingReaders(dir, id); assert.deepEqual(r.readers.map(x => x.current), [false]); assert.deepEqual(r.pending.map(x => x.name), ['Bình', 'Cúc']);
  });
});
