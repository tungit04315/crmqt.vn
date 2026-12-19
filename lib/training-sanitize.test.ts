import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { embedInfo, htmlToText, sanitizeHtml } from './training-sanitize';
import { parseDocInput, tcan, searchTextOf, MAX_HTML } from './training-core';

describe('sanitizeHtml — chặn mã độc', () => {
  const bad: [string, RegExp][] = [
    ['<script>alert(1)</script><p>ok</p>', /script|alert/i],
    ['<img src=x onerror=alert(1)>', /onerror|alert/i],
    ['<a href="javascript:alert(1)">x</a>', /javascript/i],
    ['<a href="  jav&#x09;ascript:alert(1)">x</a>', /script:/i],
    ['<a href="JaVaScRiPt:alert(1)">x</a>', /javascript/i],
    ['<a href="data:text/html;base64,PHNjcmlwdD4=">x</a>', /data:/i],
    ['<p onclick="x()" style="background:url(javascript:alert(1))">a</p>', /onclick|url\(|javascript/i],
    ['<p style="color:red;position:fixed;top:0">a</p>', /position|top:/i],
    ['<iframe src="https://evil.com"></iframe>', /iframe|evil/i],
    ['<iframe src="javascript:alert(1)"></iframe>', /iframe|javascript/i],
    ['<svg onload=alert(1)><circle/></svg>', /svg|onload/i],
    ['<style>body{display:none}</style>x', /style|display/i],
    ['<img src="javascript:alert(1)">', /javascript/i],
    ['<img src="data:image/svg+xml;base64,PHN2Zz4=">', /svg/i],
    ['<input type="text" value="x" onfocus="a()">', /input|onfocus/i],
    ['<form action="/x"><button>go</button></form>', /form|button/i],
    ['<p title="a" onmouseover="x()">hi</p>', /onmouseover/i],
    ['<<script>script>alert(1)<</script>/script>', /<script/i],
  ];
  for (const [src, re] of bad) it(`loại bỏ: ${src.slice(0, 50)}`, () => assert.doesNotMatch(sanitizeHtml(src), re, sanitizeHtml(src)));
  it('văn bản thô có < > & được thoát', () => assert.equal(sanitizeHtml('<p>a < b && c > d</p>'), '<p>a &lt; b &amp;&amp; c &gt; d</p>'));
});

describe('sanitizeHtml — giữ định dạng hợp lệ', () => {
  it('giữ kiểu chữ, căn lề, màu, bảng, danh sách việc', () => {
    const h = '<p style="text-align: center; color: #ff0000; font-size: 18px">A</p><table><tbody><tr><th colspan="2" data-colwidth="100,200">H</th></tr><tr><td>1</td><td>2</td></tr></tbody></table><ul data-type="taskList"><li data-checked="true" data-type="taskItem"><label><input type="checkbox" checked="checked"><span></span></label><div><p>Việc</p></div></li></ul>';
    const o = sanitizeHtml(h);
    assert.match(o, /text-align: center; color: #ff0000; font-size: 18px/); assert.match(o, /colspan="2"/); assert.match(o, /data-colwidth="100,200"/);
    assert.match(o, /data-type="taskList"/); assert.match(o, /<input type="checkbox" disabled checked>/);
  });
  it('liên kết an toàn: thêm rel/target; ảnh WebP nhúng giữ nguyên; YouTube nhúng giữ lại', () => {
    const o = sanitizeHtml('<a href="https://a.vn/x?a=1&amp;b=2">L</a><img src="data:image/webp;base64,UklGRg==" alt="ảnh"><iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ" width="640" height="360"></iframe>');
    assert.match(o, /href="https:\/\/a\.vn\/x\?a=1&amp;b=2" target="_blank" rel="noopener noreferrer nofollow"/); assert.match(o, /src="data:image\/webp;base64,UklGRg=="/); assert.match(o, /<iframe src="https:\/\/www\.youtube\.com\/embed\/dQw4w9WgXcQ"/);
  });
  it('cân bằng thẻ: đóng thẻ thiếu, bỏ thẻ đóng thừa; thẻ lạ chỉ bỏ thẻ giữ chữ', () => {
    assert.equal(sanitizeHtml('<p>a<b>b</p></div><font>c</font>'), '<p>a<b>b</b></p>c');
  });
  it('htmlToText bỏ thẻ và giải mã ký tự', () => assert.equal(htmlToText('<p>Xin&nbsp;chào <b>bạn</b></p><p>a &amp; b</p>'), 'Xin chào bạn a & b'));
});

describe('khung nhúng (iframe)', () => {
  const ok = ['https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3919.5!2d106.7', 'https://player.vimeo.com/video/123456789', 'https://docs.google.com/presentation/d/1AbCdEfGhIjKlMnOp/embed?start=false', 'https://docs.google.com/forms/d/e/1FAIpQLSabcdefghij/viewform?embedded=true', 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/preview', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'];
  for (const u of ok) it(`giữ: ${u.slice(8, 50)}`, () => { assert.ok(embedInfo(u)); assert.match(sanitizeHtml(`<iframe src="${u}" height="500" onload="x()"></iframe>`), /^<iframe src="https:\/\/[^"]+" width="640" height="500" frameborder="0" allowfullscreen loading="lazy"/); });
  it('khung của dịch vụ ngoài YouTube có sandbox; YouTube thì không', () => { assert.match(sanitizeHtml(`<iframe src="${ok[1]}"></iframe>`), /sandbox="allow-scripts/); assert.doesNotMatch(sanitizeHtml(`<iframe src="${ok[5]}"></iframe>`), /sandbox/); });
  const bad = ['https://evil.com/embed/x', 'http://www.youtube.com/embed/dQw4w9WgXcQ', 'https://www.youtube.com.evil.com/embed/dQw4w9WgXcQ', 'https://docs.google.com.evil.com/presentation/d/1AbCdEfGhIjKlMnOp/embed', 'https://www.google.com/maps/dir/?api=1', 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view', 'javascript:alert(1)', 'data:text/html,<script>1</script>'];
  for (const u of bad) it(`chặn: ${u.slice(0, 50)}`, () => { assert.equal(embedInfo(u), null); assert.doesNotMatch(sanitizeHtml(`<iframe src="${u}"></iframe>`), /iframe/); });
});

describe('parseDocInput & quyền', () => {
  const ok = { title: ' Kịch bản ', summary: '', categoryId: 'c1', tags: ['Gọi', 'gọi', ' mới '], status: 'draft', html: '<p>Nội dung</p><script>x</script>' };
  it('chuẩn hoá: cắt khoảng trắng, bỏ thẻ trùng, làm sạch HTML', () => {
    const r = parseDocInput(ok); assert.ok(r.ok); if (r.ok) { assert.equal(r.value.title, 'Kịch bản'); assert.deepEqual(r.value.tags, ['Gọi', 'mới']); assert.equal(r.value.html, '<p>Nội dung</p>'); assert.equal(r.value.locked, false); }
  });
  it('báo lỗi: thiếu tiêu đề/danh mục, quá nhiều thẻ, xuất bản khi trống, quá lớn', () => {
    for (const bad of [{ ...ok, title: '' }, { ...ok, categoryId: '' }, { ...ok, tags: Array.from({ length: 11 }, (_, i) => `t${i}`) }, { ...ok, status: 'x' }, { ...ok, status: 'published', html: '<p> </p>' }, { ...ok, html: `<p>${'a'.repeat(MAX_HTML + 10)}</p>` }]) assert.equal(parseDocInput(bad).ok, false);
    assert.equal(parseDocInput({ ...ok, status: 'published', html: '<img src="data:image/webp;base64,UklGRg==">' }).ok, true);
  });
  it('quyền: ai cũng sửa tài liệu thường; tài liệu khóa chỉ Quản trị viên/Giám đốc; bản nháp chỉ tác giả + quản trị', () => {
    const pub = { status: 'published' as const, locked: false, authorUid: 'u1' }, lock = { ...pub, locked: true }, draft = { ...pub, status: 'draft' as const };
    const sales = { uid: 'u2', role: 'sales' }, own = { uid: 'u1', role: 'sales' }, dir = { uid: 'd', role: 'director' };
    assert.equal(tcan.edit(sales, pub), true); assert.equal(tcan.edit(sales, lock), false); assert.equal(tcan.edit(own, lock), false); assert.equal(tcan.edit(dir, lock), true);
    assert.equal(tcan.view(sales, draft), false); assert.equal(tcan.view(own, draft), true); assert.equal(tcan.view(dir, draft), true);
    assert.equal(tcan.remove(sales, pub), false); assert.equal(tcan.remove(own, pub), true); assert.equal(tcan.remove(own, lock), false); assert.equal(tcan.remove(dir, lock), true);
    assert.equal(tcan.lock(sales), false); assert.equal(tcan.manageCategory(dir), true);
  });
  it('searchTextOf: không dấu, gồm tiêu đề + nội dung + thẻ', () => assert.match(searchTextOf({ title: 'Kịch bản Đầu tiên', summary: '', tags: ['Gọi điện'], html: '<p>Chào anh</p>' }), /kich ban dau tien goi dien chao anh/));

  describe('kiểu bảng', () => {
    it('giữ thuộc tính kiểu bảng hợp lệ và màu nền ô', () => {
      const o = sanitizeHtml('<table data-tstyle="header" data-taccent="green" data-banded="true"><tr><td style="background-color: #fee2e2">a</td></tr></table>');
      assert.match(o, /data-tstyle="header"/); assert.match(o, /data-taccent="green"/); assert.match(o, /data-banded="true"/); assert.match(o, /background-color: #fee2e2/);
    });
    it('chặn giá trị chèn mã trong data-tstyle', () => {
      const o = sanitizeHtml('<table data-tstyle="x&quot; onclick=&quot;alert(1)"><tr><td>a</td></tr></table>'); assert.doesNotMatch(o, /onclick/i);
    });
  });

  describe('ảnh có căn lề và chú thích', () => {
    it('giữ figure/figcaption và thuộc tính hợp lệ', () => {
      const o = sanitizeHtml('<figure data-img="1" data-align="center"><img src="data:image/webp;base64,AAAA" width="300" height="200" alt="a"><figcaption>Chú thích</figcaption></figure>');
      assert.match(o, /<figure data-img="1" data-align="center">/); assert.match(o, /width="300"/); assert.match(o, /<figcaption>Chú thích<\/figcaption>/);
    });
    it('chặn chú thích chứa mã', () => { assert.doesNotMatch(sanitizeHtml('<figure><figcaption><script>x</script><b onclick="1">t</b></figcaption></figure>'), /script|onclick/i); });
  });

  describe('ảnh thư viện nội bộ', () => {
    it('cho đường dẫn ảnh thư viện đúng dạng, chặn dạng khác', () => {
      assert.match(sanitizeHtml('<img src="/api/training/images/0123456789abcdef0123456789abcdef">'), /src="\/api\/training\/images\/0123456789abcdef0123456789abcdef"/);
      for (const bad of ['/api/training/images/abc', '/api/users', '/api/training/images/0123456789abcdef0123456789abcdef/../x', '//evil.com/x.png']) assert.doesNotMatch(sanitizeHtml(`<img src="${bad}">`), /<img/);
    });
  });
});
