// Làm sạch HTML của Tài liệu đào tạo: danh sách cho phép (allowlist), KHÔNG dùng thư viện ngoài.
// Chạy ở máy chủ trước khi lưu. Mọi thẻ/thuộc tính/kiểu không nằm trong danh sách đều bị bỏ; văn bản luôn được thoát ký tự.

const VOID = new Set(['br', 'hr', 'img', 'input', 'col']);
const ALLOWED = new Set(['p', 'br', 'hr', 'div', 'span', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'del', 'sub', 'sup', 'mark', 'code', 'pre', 'blockquote',
  'ul', 'ol', 'li', 'a', 'img', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'colgroup', 'col', 'label', 'input', 'iframe', 'figure', 'figcaption']);
/** Bỏ luôn cả nội dung bên trong */
const DROP = new Set(['script', 'style', 'noscript', 'template', 'object', 'embed', 'svg', 'math', 'textarea', 'select', 'button', 'form', 'title', 'head', 'iframe', 'frame', 'frameset', 'applet']);

const STYLE_PROPS = new Set(['color', 'background-color', 'text-align', 'font-size', 'font-family', 'line-height', 'margin-left', 'padding-left', 'text-indent', 'width', 'min-width', 'height', 'vertical-align', 'font-weight', 'font-style', 'text-decoration']);
const DATA_ATTRS = new Set(['data-type', 'data-checked', 'data-color', 'data-youtube-video', 'data-embed-frame', 'data-colwidth', 'data-tstyle', 'data-taccent', 'data-banded', 'data-firstcol', 'data-img', 'data-align']);

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
export function decodeEntities(s: string): string {
  return s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (m, hex: string | undefined, dec: string | undefined, name: string | undefined) => {
    if (hex || dec) { const n = hex ? parseInt(hex, 16) : parseInt(dec!, 10); return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ''; }
    return NAMED[name!.toLowerCase()] ?? m;
  });
}
const escAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escText = (s: string) => s.replace(/&(?!(?:#\d+|#x[0-9a-f]+|[a-z][a-z0-9]*);)/gi, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Chỉ cho http(s), mailto, tel. Bỏ ký tự điều khiển/khoảng trắng trước khi so khớp để chặn "java\tscript:". */
export function safeHref(v: string): string | null {
  const u = decodeEntities(v).trim(), probe = u.replace(/[\u0000-\u0020\u007f-\u009f]/g, '').toLowerCase();
  if (!u || u.length > 2000) return null;
  return /^(https?:|mailto:|tel:)/.test(probe) ? u : null;
}
const IMG_DATA = /^data:image\/(?:webp|png|jpeg|gif);base64,[A-Za-z0-9+/]+={0,2}$/;
export function safeImgSrc(v: string): string | null {
  const u = decodeEntities(v).trim();
  if (IMG_DATA.test(u) || /^\/api\/training\/images\/[a-f0-9]{32}$/.test(u)) return u;
  return /^https:\/\/[^\s"'<>]{1,1900}$/i.test(u) ? u : null;
}
/** Nguồn khung nhúng (iframe) được phép — chỉ các dịch vụ uy tín. Nguồn khác bị bỏ để tránh khung lừa đảo/mã độc. */
const EMBEDS: { kind: 'youtube' | 'frame'; label: string; re: RegExp }[] = [
  { kind: 'youtube', label: 'YouTube', re: /^https:\/\/(?:www\.)?(?:youtube\.com|youtube-nocookie\.com)\/embed\/[\w-]{6,20}(?:\?[\w=&%.-]{0,200})?$/ },
  { kind: 'frame', label: 'Vimeo', re: /^https:\/\/player\.vimeo\.com\/video\/\d{4,12}(?:\?[\w=&%.-]{0,200})?$/ },
  { kind: 'frame', label: 'Google Maps', re: /^https:\/\/www\.google\.com\/maps\/embed\?[^\s"'<>\\]{1,2000}$/ },
  { kind: 'frame', label: 'Google Docs / Slides / Sheets / Forms', re: /^https:\/\/docs\.google\.com\/(?:presentation|document|spreadsheets|forms)\/d\/(?:e\/)?[\w-]{10,100}\/(?:embed|preview|pubembed|pub|viewform)(?:\?[\w=&%.-]{0,300})?$/ },
  { kind: 'frame', label: 'Google Drive', re: /^https:\/\/drive\.google\.com\/file\/d\/[\w-]{10,100}\/preview$/ },
];
export const EMBED_PROVIDERS = EMBEDS.map(e => e.label);
/** Nhận diện địa chỉ nhúng hợp lệ (dùng ở cả hộp thoại chèn và bộ lọc). */
export function embedInfo(src: string): { kind: 'youtube' | 'frame'; label: string } | null {
  const u = decodeEntities(src).trim(), e = EMBEDS.find(x => x.re.test(u)); return e ? { kind: e.kind, label: e.label } : null;
}

function cleanStyle(v: string): string {
  const out: string[] = [];
  for (const part of decodeEntities(v).split(';')) {
    const i = part.indexOf(':'); if (i < 0) continue;
    const k = part.slice(0, i).trim().toLowerCase(), val = part.slice(i + 1).trim();
    if (!STYLE_PROPS.has(k) || !val || val.length > 120) continue;
    if (/url\s*\(|expression|javascript|@import|[\\<>{}]/i.test(val) || !/^[#\w\s.,%()'"+\-/]+$/.test(val)) continue;
    out.push(`${k}: ${val}`);
  }
  return out.join('; ');
}
const int = (v: string, min: number, max: number) => { const n = Number(decodeEntities(v).trim()); return Number.isInteger(n) && n >= min && n <= max ? String(n) : null; };

function cleanAttrs(tag: string, raw: Record<string, string>): string {
  const out: string[] = [], put = (k: string, v: string | null) => { if (v !== null && v !== '') out.push(` ${k}="${escAttr(v)}"`); };
  for (const [k, v] of Object.entries(raw)) {
    if (k === 'style') put('style', cleanStyle(v));
    else if (k === 'class') { const c = decodeEntities(v).split(/\s+/).filter(x => /^language-[\w+-]{1,30}$/.test(x)); if (tag === 'code' && c.length) put('class', c.join(' ')); }
    else if (DATA_ATTRS.has(k)) { const d = decodeEntities(v); if (/^[\w\s,.#()%-]{0,80}$/.test(d)) put(k, d); }
    else if ((k === 'colspan' || k === 'rowspan') && (tag === 'td' || tag === 'th')) put(k, int(v, 1, 50));
    else if (k === 'start' && tag === 'ol') put(k, int(v, 0, 100000));
    else if (k === 'type' && tag === 'ol' && /^[1aAiI]$/.test(v)) put(k, v);
    else if (tag === 'a' && k === 'href') put('href', safeHref(v));
    else if (tag === 'a' && k === 'title') put('title', decodeEntities(v).slice(0, 200));
    else if (tag === 'img') {
      if (k === 'src') put('src', safeImgSrc(v));
      else if (k === 'alt' || k === 'title') put(k, decodeEntities(v).slice(0, 300));
      else if (k === 'width' || k === 'height') put(k, int(v, 1, 5000));
    } else if (tag === 'col' && k === 'span') put(k, int(v, 1, 50));
  }
  if (tag === 'a' && out.some(x => x.startsWith(' href='))) out.push(' target="_blank"', ' rel="noopener noreferrer nofollow"');
  return out.join('');
}

const ATTR = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
function parseAttrs(s: string): Record<string, string> {
  const o: Record<string, string> = {};
  for (const m of s.matchAll(ATTR)) { const k = m[1].toLowerCase(); if (!(k in o)) o[k] = m[2] ?? m[3] ?? m[4] ?? ''; }
  return o;
}
const TOKEN = /<!--[\s\S]*?-->|<\/?[a-zA-Z][^>]*>|<|[^<]+/g;

export function sanitizeHtml(html: string): string {
  const out: string[] = [], stack: string[] = []; let skip = '';
  for (const t of html.matchAll(TOKEN)) {
    const tok = t[0];
    if (tok.startsWith('<!--')) continue;
    const tagM = /^<(\/?)([a-zA-Z][a-zA-Z0-9-]*)([\s\S]*?)(\/?)>$/.exec(tok);
    if (!tagM) { if (!skip) out.push(escText(tok === '<' ? '<' : tok)); continue; }
    const closing = tagM[1] === '/', name = tagM[2].toLowerCase(), rest = tagM[3];
    if (skip) { if (closing && name === skip) skip = ''; continue; }
    if (DROP.has(name)) {
      if (closing) continue;
      if (name === 'iframe') { // chỉ giữ khung nhúng từ nguồn trong danh sách cho phép
        const a = parseAttrs(rest), src = decodeEntities(a.src ?? '').trim(), info = embedInfo(src);
        if (info) out.push(`<iframe src="${escAttr(src)}" width="${int(a.width ?? '', 100, 2000) ?? '640'}" height="${int(a.height ?? '', 100, 2000) ?? '360'}" frameborder="0" allowfullscreen loading="lazy"${info.kind === 'frame' ? ' sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-forms"' : ''}></iframe>`);
      }
      if (!/\/\s*>$/.test(tok)) skip = name;
      continue;
    }
    if (!ALLOWED.has(name)) continue; // thẻ lạ: bỏ thẻ, giữ chữ bên trong
    if (closing) {
      const at = stack.lastIndexOf(name); if (at < 0 || VOID.has(name)) continue;
      while (stack.length > at) out.push(`</${stack.pop()}>`);
      continue;
    }
    const attrs = parseAttrs(rest);
    if (name === 'input') { if ((attrs.type ?? '').toLowerCase() === 'checkbox') out.push(`<input type="checkbox" disabled${'checked' in attrs ? ' checked' : ''}>`); continue; }
    const at = cleanAttrs(name, attrs); if (name === 'img' && !at.includes(' src="')) continue; // ảnh không có nguồn hợp lệ: bỏ hẳn
    out.push(`<${name}${at}>`);
    if (!VOID.has(name)) stack.push(name);
  }
  while (stack.length) out.push(`</${stack.pop()}>`);
  return out.join('');
}

/** Văn bản thuần (để tìm kiếm / tóm tắt). */
export function htmlToText(html: string): string {
  return decodeEntities(html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<\/(p|div|h[1-6]|li|tr|blockquote|pre)>|<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}
