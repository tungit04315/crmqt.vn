import { beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDb } from './testing/fake-firestore';
import type { Ctx } from './auth';
import { HttpError } from './errors';

let fake: FakeDb;
mock.module('./firebase-admin', { namedExports: { adminDb: () => fake, adminAuth: () => { throw new Error('không dùng'); } } });
let U: typeof import('./utilities');

const ctx = (uid: string, role: string, org = 'org1'): Ctx => ({ uid, name: `Tên ${uid}`, role, orgId: org, departmentId: null, branchId: null });
const dir = ctx('dir', 'director'), sale = ctx('s1', 'sales'), other = ctx('x', 'director', 'org2');
let n = 0; const rid = () => `req-${String(++n).padStart(16, '0')}`;
const fails = (p: Promise<unknown>, status: number, code?: string) => assert.rejects(p, (e: unknown) => e instanceof HttpError && e.status === status && (!code || e.code === code));
beforeEach(async () => { fake = new FakeDb(); U = await import('./utilities'); });

const add = async (name: string, extra: Record<string, unknown> = {}) => {
  const cats = (await U.listUtilities(dir)).categories; return U.createUtility(dir, { requestId: rid(), name, url: 'drive.google.com', description: '', categoryId: cats[0].id, status: 'active', ...extra });
};

describe('tiện ích', () => {
  it('danh mục mặc định được tạo lần đầu; chỉ quản trị viên/giám đốc thêm tiện ích', async () => {
    const l = await U.listUtilities(sale); assert.ok(l.categories.length >= 5); assert.equal(l.can.manage, false);
    await fails(U.createUtility(sale, { requestId: rid(), name: 'A', url: 'a.com', categoryId: l.categories[0].id }), 403);
  });
  it('chuẩn hóa link, chặn giao thức lạ, bắt buộc danh mục thuộc tổ chức', async () => {
    const { categories } = await U.listUtilities(dir);
    const id = await add('Drive', { url: 'drive.google.com/drive' }); const it = (await U.listUtilities(dir)).items.find(i => i.id === id.id)!; assert.equal(it.url, 'https://drive.google.com/drive');
    await fails(add('X', { url: 'javascript:alert(1)' }), 400); await fails(add('X', { url: 'ftp://a.com' }), 400); await fails(add('X', { url: 'http://user:pw@a.com' }), 400); await fails(add('X', { url: 'localhost' }), 400);
    await fails(add('X', { categoryId: 'khong-co' }), 404); await fails(add(' '), 400);
    await U.listUtilities(other); await fails(U.createUtility(other, { requestId: rid(), name: 'Y', url: 'a.com', categoryId: categories[0].id }), 404);
  });
  it('gửi lại cùng requestId không tạo thêm', async () => {
    const { categories } = await U.listUtilities(dir), body = { requestId: rid(), name: 'Zalo', url: 'zalo.me', categoryId: categories[0].id };
    const a = await U.createUtility(dir, body), b = await U.createUtility(dir, body); assert.equal(a.id, b.id); assert.equal((await U.listUtilities(dir)).items.length, 1);
  });
  it('người thường không thấy tiện ích đã ẩn; tạm dừng vẫn thấy', async () => {
    await add('Công khai'); const p = await add('Tạm dừng', { status: 'paused' }); await add('Ẩn', { status: 'hidden' });
    const s = await U.listUtilities(sale); assert.deepEqual(s.items.map(i => i.name).sort(), ['Công khai', 'Tạm dừng'].sort()); assert.equal(s.items.find(i => i.id === p.id)!.status, 'paused');
    assert.equal((await U.listUtilities(dir)).items.length, 3);
  });
  it('đổi trạng thái nhanh, sửa đầy đủ, xóa; không đụng tổ chức khác', async () => {
    const a = await add('Canva'); await U.updateUtility(dir, a.id, { status: 'paused' }); assert.equal((await U.listUtilities(dir)).items[0].status, 'paused');
    await fails(U.updateUtility(dir, a.id, { status: 'bậy' }), 400); await fails(U.updateUtility(sale, a.id, { status: 'active' }), 403); await fails(U.updateUtility(other, a.id, { status: 'active' }), 404);
    const cats = (await U.listUtilities(dir)).categories; await U.updateUtility(dir, a.id, { name: 'Canva Pro', url: 'canva.com', description: 'Thiết kế', categoryId: cats[3].id, status: 'active' });
    const it = (await U.listUtilities(dir)).items[0]; assert.equal(it.name, 'Canva Pro'); assert.equal(it.categoryId, cats[3].id); assert.equal(it.status, 'active');
    await fails(U.deleteUtility(sale, a.id), 403); await U.deleteUtility(dir, a.id); assert.equal((await U.listUtilities(dir)).items.length, 0);
  });
  it('thao tác hàng loạt: đổi trạng thái, xóa, bỏ qua mã lạ, giới hạn số lượng', async () => {
    const a = await add('A'), b = await add('B'), c = await add('C');
    assert.equal((await U.bulkUtilities(dir, { ids: [a.id, b.id, 'ma-la'], action: 'hidden' })).done, 2); assert.equal((await U.listUtilities(sale)).items.length, 1);
    assert.equal((await U.bulkUtilities(dir, { ids: [a.id, b.id], action: 'delete' })).done, 2); assert.deepEqual((await U.listUtilities(dir)).items.map(i => i.id), [c.id]);
    await fails(U.bulkUtilities(dir, { ids: [], action: 'active' }), 400); await fails(U.bulkUtilities(dir, { ids: [c.id], action: 'x' }), 400); await fails(U.bulkUtilities(sale, { ids: [c.id], action: 'delete' }), 403);
    await fails(U.bulkUtilities(dir, { ids: Array.from({ length: 101 }, (_, i) => `i${i}`), action: 'active' }), 400);
  });
  it('danh mục: thêm, trùng tên (không dấu), đổi tên/màu, chỉ xóa khi không còn tiện ích', async () => {
    const x = await U.createUtilityCategory(dir, { name: 'Kế toán' }); await fails(U.createUtilityCategory(dir, { name: 'ke toan' }), 409); await fails(U.createUtilityCategory(sale, { name: 'Z' }), 403); await fails(U.createUtilityCategory(dir, { name: ' ' }), 400);
    await U.updateUtilityCategory(dir, x.id, { name: 'Kế toán 2', color: 'rose' }); await fails(U.updateUtilityCategory(dir, x.id, { color: 'tím' }), 400); await fails(U.updateUtilityCategory(dir, x.id, {}), 400);
    const l = (await U.listUtilities(dir)).categories.find(c => c.id === x.id)!; assert.equal(l.name, 'Kế toán 2'); assert.equal(l.color, 'rose');
    await add('Misa', { categoryId: x.id }); await fails(U.deleteUtilityCategory(dir, x.id), 409, 'in-use');
    const [it] = (await U.listUtilities(dir)).items; await U.deleteUtility(dir, it.id); await U.deleteUtilityCategory(dir, x.id); await fails(U.deleteUtilityCategory(dir, x.id), 404);
  });
});
