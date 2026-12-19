import { beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDb } from './testing/fake-firestore';
import type { Ctx } from './auth';
import { HttpError } from './errors';

let fake: FakeDb;
mock.module('./firebase-admin', { namedExports: { adminDb: () => fake, adminAuth: () => { throw new Error('không dùng'); } } });
let T: typeof import('./training-images');

const ctx = (uid: string, role: string, org = 'org1'): Ctx => ({ uid, name: `Tên ${uid}`, role, orgId: org, departmentId: null, branchId: null });
const dir = ctx('dir', 'director'), s1 = ctx('sales1', 'sales'), s2 = ctx('sales2', 'sales'), other = ctx('x', 'director', 'org2');
let n = 0; const rid = () => `req-${String(++n).padStart(16, '0')}`;
const fails = (p: Promise<unknown>, status: number, code?: string) => assert.rejects(p, (e: unknown) => e instanceof HttpError && e.status === status && (!code || e.code === code));
const webp = (extra = 50) => `data:image/webp;base64,${Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(extra, 1)]).toString('base64')}`;
const jpeg = () => `data:image/jpeg;base64,${Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40, 2)]).toString('base64')}`;
const up = (extra: Record<string, unknown> = {}) => ({ requestId: rid(), folderId: null, name: 'Máy giặt', dataUrl: webp(), thumb: jpeg(), width: 800, height: 600, ...extra });

beforeEach(async () => { fake = new FakeDb(); T = await import('./training-images'); });

describe('thư mục ảnh', () => {
  it('tạo, chặn trùng tên cùng cấp (không dấu), đổi tên, giới hạn độ sâu', async () => {
    const a = await T.createImageFolder(s1, { name: 'Sản phẩm' }); await fails(T.createImageFolder(s2, { name: 'san pham' }), 409, 'exists');
    const b = await T.createImageFolder(s1, { name: 'Máy giặt', parentId: a.id }), c = await T.createImageFolder(s1, { name: 'Aqua', parentId: b.id });
    await fails(T.createImageFolder(s1, { name: 'Quá sâu', parentId: c.id }), 400); await fails(T.createImageFolder(s1, { name: ' ' }), 400); await fails(T.createImageFolder(s1, { name: 'a/b' }), 400);
    await T.renameImageFolder(s1, a.id, { name: 'Sản phẩm 2' }); await fails(T.renameImageFolder(s2, a.id, { name: 'X' }), 403); await T.renameImageFolder(dir, a.id, { name: 'Sản phẩm 3' });
    await fails(T.renameImageFolder(other, a.id, { name: 'X' }), 404);
    const l = await T.listImageLibrary(s2); assert.deepEqual(l.folders.map(x => x.name).sort(), ['Aqua', 'Máy giặt', 'Sản phẩm 3'].sort());
  });
  it('không xóa thư mục còn thư mục con hoặc còn ảnh', async () => {
    const a = await T.createImageFolder(s1, { name: 'A' }), b = await T.createImageFolder(s1, { name: 'B', parentId: a.id });
    await fails(T.deleteImageFolder(s1, a.id), 409, 'in-use'); await T.uploadImage(s1, up({ folderId: b.id })); await fails(T.deleteImageFolder(s1, b.id), 409, 'in-use');
    await fails(T.deleteImageFolder(s2, b.id), 403);
    const c = await T.createImageFolder(s1, { name: 'C' }); await T.deleteImageFolder(s1, c.id); assert.equal((await T.listImageLibrary(s1)).folders.length, 2);
  });
});

describe('ảnh', () => {
  it('tải lên: lưu thông tin + dữ liệu riêng; gửi lại cùng mã yêu cầu không tạo hai ảnh; đếm thư mục', async () => {
    const f = await T.createImageFolder(s1, { name: 'F' }), body = up({ folderId: f.id }), a = await T.uploadImage(s1, body), b = await T.uploadImage(s1, body);
    assert.equal(b.id, a.id); assert.equal(b.duplicate, true); assert.match(a.src, /^\/api\/training\/images\/[a-f0-9]{32}$/);
    assert.equal(fake.docsIn('trainingImages').length, 1); assert.equal(fake.docsIn('trainingImageData').length, 1);
    const l = await T.listImageLibrary(s2, { folder: f.id }); assert.equal(l.images.length, 1); assert.equal(l.folders[0].count, 1); assert.equal(l.images[0].can.remove, false);
    assert.equal((await T.listImageLibrary(s2)).images.length, 0); // ảnh ở thư mục khác không lẫn vào “gốc”
  });
  it('từ chối ảnh sai định dạng thật, quá lớn, thumb sai, thư mục lạ', async () => {
    await fails(T.uploadImage(s1, up({ dataUrl: `data:image/webp;base64,${Buffer.from('không phải ảnh').toString('base64')}` })), 400);
    await fails(T.uploadImage(s1, up({ dataUrl: jpeg().replace('image/jpeg', 'image/webp') })), 400); // khai báo webp nhưng thật là jpeg
    await fails(T.uploadImage(s1, up({ dataUrl: webp(800_000) })), 400); await fails(T.uploadImage(s1, up({ thumb: 'data:text/html;base64,AAAA' })), 400);
    await fails(T.uploadImage(s1, up({ folderId: 'khong-co' })), 404); await fails(T.uploadImage(s1, up({ requestId: 'ngan' })), 400); await fails(T.uploadImage(s1, up({ width: 0 })), 400);
  });
  it('đổi tên / chuyển thư mục: người tải lên hoặc Quản trị-Giám đốc; tổ chức khác không thấy', async () => {
    const f = await T.createImageFolder(s1, { name: 'F' }), a = await T.uploadImage(s1, up({ name: 'Cũ' }));
    await T.renameOrMoveImage(s1, a.id, { name: 'Mới', folderId: f.id }); await fails(T.renameOrMoveImage(s2, a.id, { name: 'X' }), 403); await T.renameOrMoveImage(dir, a.id, { folderId: 'root' });
    await fails(T.renameOrMoveImage(other, a.id, { name: 'X' }), 404); await fails(T.renameOrMoveImage(s1, a.id, { name: '' }), 400); await fails(T.renameOrMoveImage(s1, a.id, { folderId: 'khong-co' }), 404);
    const l = await T.listImageLibrary(s1); assert.equal(l.images[0].name, 'Mới'); assert.equal(l.folders[0].count, 0);
  });
  it('tìm theo tên không dấu trong mọi thư mục', async () => {
    const f = await T.createImageFolder(s1, { name: 'F' }); await T.uploadImage(s1, up({ name: 'Điều hòa Daikin', folderId: f.id })); await T.uploadImage(s1, up({ name: 'Máy giặt' }));
    assert.deepEqual((await T.listImageLibrary(s2, { q: 'dieu hoa' })).images.map(i => i.name), ['Điều hòa Daikin']);
  });
  it('xóa: cảnh báo khi đang được dùng trong bài, xóa bắt buộc được; xóa cả dữ liệu', async () => {
    const a = await T.uploadImage(s1, up());
    fake.data.set('trainingDocs/d1', { organizationId: 'org1', title: 'Kịch bản A', html: `<p><img src="${a.src}"></p>` });
    fake.data.set('trainingDocs/d2', { organizationId: 'org1', title: 'Đã xóa', html: `<img src="${a.src}">`, deletedAt: 1 });
    await fails(T.deleteImage(s2, a.id), 403); await assert.rejects(T.deleteImage(s1, a.id), (e: unknown) => e instanceof HttpError && e.code === 'in-use' && e.message.includes('Kịch bản A') && !e.message.includes('Đã xóa'));
    await T.deleteImage(s1, a.id, true); assert.equal(fake.docsIn('trainingImages').length, 0); assert.equal(fake.docsIn('trainingImageData').length, 0);
    const b = await T.uploadImage(s1, up()); await T.deleteImage(dir, b.id);
  });
  it('phục vụ ảnh: đúng loại, cache dài hạn, id sai → 404', async () => {
    const a = await T.uploadImage(s1, up()), r = await T.getImageFile(a.id);
    assert.equal(r.headers.get('content-type'), 'image/webp'); assert.match(r.headers.get('cache-control') ?? '', /immutable/); assert.equal(r.headers.get('x-content-type-options'), 'nosniff'); assert.ok((await r.arrayBuffer()).byteLength > 10);
    await fails(T.getImageFile('abc'), 404); await fails(T.getImageFile('0'.repeat(32)), 404);
  });
});
