// HTML (đã làm sạch, từ trình soạn thảo) → nội dung pdfmake. Hàm thuần, không phụ thuộc pdfmake nên kiểm thử được ở Node.
// Giữ: đoạn, tiêu đề 1–4, đậm/nghiêng/gạch chân/gạch ngang, chỉ số trên/dưới, màu chữ, tô nền, cỡ chữ, căn lề, giãn dòng, thụt lề,
// danh sách (gạch đầu dòng, đánh số, tick, lồng nhau), trích dẫn, khối mã, đường kẻ, liên kết. Chỉ có một phông (Roboto) trong PDF.
import { decodeEntities } from './training-sanitize';
import { descHtml } from './rich-text';

interface El { tag: string; attrs: Record<string, string>; kids: Node[] }
type Node = El | string;
const VOID = new Set(['br', 'hr', 'img', 'input', 'col']);
const ATTR = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
const TOKEN = /<!--[\s\S]*?-->|<\/?[a-zA-Z][^>]*>|[^<]+/g;

export function parseHtml(html: string): Node[] {
  const root: El = { tag: '#root', attrs: {}, kids: [] }, stack: El[] = [root];
  for (const m of html.matchAll(TOKEN)) {
    const t = m[0]; if (t.startsWith('<!--')) continue;
    if (t[0] !== '<') { stack[stack.length - 1].kids.push(decodeEntities(t)); continue; }
    const close = t[1] === '/', name = /^<\/?([a-zA-Z][a-zA-Z0-9]*)/.exec(t)![1].toLowerCase();
    if (close) { const i = stack.map(x => x.tag).lastIndexOf(name); if (i > 0) stack.length = i; continue; }
    const attrs: Record<string, string> = {}; for (const a of t.replace(/^<\/?[a-zA-Z0-9]+/, '').matchAll(ATTR)) attrs[a[1].toLowerCase()] = decodeEntities(a[2] ?? a[3] ?? a[4] ?? '');
    const el: El = { tag: name, attrs, kids: [] }; stack[stack.length - 1].kids.push(el);
    if (!VOID.has(name) && !t.endsWith('/>')) stack.push(el);
  }
  return root.kids;
}

/** Ký tự mà phông PDF không có → ký tự tương đương hiển thị được. */
const GLYPH: Record<string, string> = { '✓': '√', '✔': '√', '☑': '√', '✅': '√', '✗': '×', '✘': '×', '✕': '×', '☐': '○', '→': '->', '←': '<-', '★': '*', '☆': '*', '➜': '->', '➤': '>', '▪': '•', '◦': '○', '\u00a0': ' ' };
const glyphs = (s: string) => s.replace(/[✓✔☑✅✗✘✕☐→←★☆➜➤▪◦\u00a0]/g, c => GLYPH[c] ?? c);

export interface RichOpts { base?: number; color?: string; editorBasePx?: number }
interface Ctx { bold?: boolean; italics?: boolean; under?: boolean; strike?: boolean; color?: string; bg?: string; size: number; link?: string; code?: boolean; pre?: boolean }
type Run = Record<string, unknown>;

const style = (el: El): Record<string, string> => {
  const o: Record<string, string> = {}; for (const p of (el.attrs.style ?? '').split(';')) { const i = p.indexOf(':'); if (i > 0) o[p.slice(0, i).trim().toLowerCase()] = p.slice(i + 1).trim(); } return o;
};
const BLOCK = new Set(['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'blockquote', 'pre', 'hr', 'table', 'figure', 'thead', 'tbody', 'tr']);
const HEAD: Record<string, number> = { h1: 1.8, h2: 1.45, h3: 1.2, h4: 1.05, h5: 1, h6: 1 };

export function richToPdf(html: string, o: RichOpts = {}): Record<string, unknown>[] {
  const base = o.base ?? 8.5, color = o.color ?? '#334155', k = base / (o.editorBasePx ?? 15), pt = (px: number) => Math.round(px * k * 100) / 100;
  const lh = (v: string | undefined) => { const n = Number(v); return Number.isFinite(n) && n >= 1 && n <= 3 ? Math.round((0.8 * n + 0.3) * 100) / 100 : 1.35; };
  const okColor = (v: string | undefined) => (v && /^[#\w(),.\s%]+$/.test(v) ? v : undefined);
  const ctxOf = (el: El, c: Ctx): Ctx => {
    const n: Ctx = { ...c }, s = style(el);
    switch (el.tag) {
      case 'strong': case 'b': n.bold = true; break; case 'em': case 'i': n.italics = true; break; case 'u': n.under = true; break; case 's': case 'strike': case 'del': n.strike = true; break;
      case 'sub': case 'sup': n.size = c.size * 0.7; break; case 'mark': n.bg = okColor(el.attrs['data-color']) || okColor(s['background-color']) || '#fef08a'; break;
      case 'code': if (!c.pre) { n.bg = '#eef2ff'; n.color = '#4338ca'; n.code = true; } break;
      case 'a': if (/^(https?:|mailto:|tel:)/i.test(el.attrs.href ?? '')) { n.link = el.attrs.href; n.color = '#2563eb'; n.under = true; } break;
    }
    if (okColor(s.color)) n.color = s.color; if (okColor(s['background-color'])) n.bg = s['background-color'];
    const fs = /^([\d.]+)px$/.exec(s['font-size'] ?? ''); if (fs) n.size = pt(Number(fs[1]));
    if (/^(bold|[6-9]00)$/.test(s['font-weight'] ?? '')) n.bold = true; if (s['font-style'] === 'italic') n.italics = true;
    if (/underline/.test(s['text-decoration'] ?? '')) n.under = true; if (/line-through/.test(s['text-decoration'] ?? '')) n.strike = true;
    return n;
  };
  const runOf = (text: string, c: Ctx): Run => {
    const dec = [...(c.under ? ['underline'] : []), ...(c.strike ? ['lineThrough'] : [])];
    return { text: glyphs(text), fontSize: c.size, ...(c.bold ? { bold: true } : {}), ...(c.italics ? { italics: true } : {}), ...(dec.length ? { decoration: dec } : {}), ...(c.color ? { color: c.color } : {}), ...(c.bg ? { background: c.bg } : {}), ...(c.link ? { link: c.link } : {}) };
  };
  function inline(nodes: Node[], c: Ctx, out: Run[]) {
    for (const n of nodes) {
      if (typeof n === 'string') { const t = c.pre ? n : n.replace(/\s+/g, ' '); if (t) out.push(runOf(t, c)); continue; }
      if (n.tag === 'br') { out.push({ text: '\n', fontSize: c.size }); continue; }
      if (n.tag === 'input' || n.tag === 'img' || n.tag === 'label') continue;
      inline(n.kids, ctxOf(n, c), out);
    }
  }
  const trimRuns = (runs: Run[]): Run[] => {
    const r = runs.map(x => ({ ...x })); while (r.length && /^\s*$/.test(String(r[0].text)) && r[0].text !== '\n') r.shift(); while (r.length && /^\s*$/.test(String(r[r.length - 1].text)) && r[r.length - 1].text !== '\n') r.pop();
    if (r.length) { r[0].text = String(r[0].text).replace(/^ +/, ''); r[r.length - 1].text = String(r[r.length - 1].text).replace(/ +$/, ''); } return r;
  };
  const para = (el: El | null, nodes: Node[], c: Ctx, extra: Record<string, unknown> = {}): Record<string, unknown> => {
    const s = el ? style(el) : {}, runs = trimRuns((() => { const r: Run[] = []; inline(nodes, c, r); return r; })());
    const ind = /^([\d.]+)px$/.exec(s['margin-left'] ?? s['padding-left'] ?? ''), al = ['left', 'center', 'right', 'justify'].includes(s['text-align']) ? s['text-align'] : undefined;
    const top = el && HEAD[el.tag] ? pt(8) : 0, bottom = pt(el && HEAD[el.tag] ? 5 : 6);
    return { text: runs.length ? runs : ' ', fontSize: c.size, color, lineHeight: lh(s['line-height']), margin: [ind ? pt(Number(ind[1])) : 0, top, 0, bottom], ...(al ? { alignment: al } : {}), ...extra };
  };
  const hasBlock = (nodes: Node[]): boolean => nodes.some(n => typeof n !== 'string' && (BLOCK.has(n.tag) || hasBlock(n.kids)));
  function blocks(nodes: Node[], c: Ctx): Record<string, unknown>[] {
    const out: Record<string, unknown>[] = []; let pend: Node[] = [];
    const flush = () => { if (pend.some(n => typeof n !== 'string' || n.trim())) out.push(para(null, pend, c)); pend = []; };
    for (const n of nodes) {
      if (typeof n === 'string' || !BLOCK.has(n.tag)) { pend.push(n); continue; }
      flush();
      if (HEAD[n.tag]) { out.push(para(n, n.kids, { ...ctxOf(n, c), size: c.size * HEAD[n.tag], bold: true, color: '#0f172a' })); continue; }
      switch (n.tag) {
        case 'p': out.push(para(n, n.kids, ctxOf(n, c))); break;
        case 'div': case 'figure': case 'thead': case 'tbody': if (hasBlock(n.kids)) out.push(...blocks(n.kids, ctxOf(n, c))); else out.push(para(n, n.kids, ctxOf(n, c))); break;
        case 'ul': case 'ol': out.push(list(n, c)); break;
        case 'blockquote': out.push({ table: { widths: ['*'], body: [[{ stack: blocks(n.kids, { ...c, italics: true, color: '#475569' }) }]] }, layout: { hLineWidth: () => 0, vLineWidth: (i: number) => (i === 0 ? 2.5 : 0), vLineColor: () => '#93c5fd', paddingLeft: () => 8, paddingRight: () => 4, paddingTop: () => 1, paddingBottom: () => 0 }, margin: [0, 1, 0, 5] }); break;
        case 'pre': { const t: string[] = []; const walk = (ns: Node[]) => ns.forEach(x => { if (typeof x === 'string') t.push(x); else if (x.tag === 'br') t.push('\n'); else walk(x.kids); }); walk(n.kids);
          out.push({ table: { widths: ['*'], body: [[{ text: glyphs(t.join('').replace(/\n$/, '')), preserveLeadingSpaces: true, fontSize: c.size * 0.92, color: '#e2e8f0', lineHeight: 1.25 }]] }, layout: { fillColor: () => '#0f172a', hLineWidth: () => 0, vLineWidth: () => 0, paddingLeft: () => 7, paddingRight: () => 7, paddingTop: () => 5, paddingBottom: () => 5 }, margin: [0, 1, 0, 6] }); break; }
        case 'hr': out.push({ canvas: [{ type: 'line', x1: 0, y1: 0, x2: 200, y2: 0, lineWidth: 0.6, lineColor: '#cbd5e1' }], margin: [0, 3, 0, 5] }); break;
        case 'table': case 'tr': { // không dựng bảng trong mô tả: mỗi hàng thành một dòng, các ô ngăn bởi “ | ”
          const rows: El[] = []; const w = (ns: Node[]) => ns.forEach(x => { if (typeof x !== 'string') { if (x.tag === 'tr') rows.push(x); else w(x.kids); } }); if (n.tag === 'tr') rows.push(n); else w(n.kids);
          for (const r of rows) out.push(para(null, r.kids.flatMap((cell, i) => (typeof cell === 'string' ? [] : [...(i ? [' | '] : []), ...cell.kids])), c)); break; }
        case 'li': out.push(...blocks(n.kids, c)); break;
      }
    }
    flush(); return out;
  }
  function list(el: El, c: Ctx): Record<string, unknown> {
    const task = el.attrs['data-type'] === 'taskList', ordered = el.tag === 'ol';
    const items = el.kids.filter((x): x is El => typeof x !== 'string' && x.tag === 'li').map(li => {
      const inner = blocks(li.kids.filter(x => typeof x === 'string' || x.tag !== 'label'), c), mark = li.attrs['data-checked'] === 'true' ? '[√] ' : '[ ] ';
      if (task && inner[0] && Array.isArray(inner[0].text)) (inner[0].text as Run[]).unshift({ text: mark, fontSize: c.size, color });
      const tight = inner.map((b, i) => (i === inner.length - 1 && b.margin ? { ...b, margin: [(b.margin as number[])[0], (b.margin as number[])[1], 0, 1] } : b));
      return tight.length === 1 && !('ul' in tight[0] || 'ol' in tight[0]) ? tight[0] : { stack: tight };
    });
    const start = Number(el.attrs.start);
    return { [ordered ? 'ol' : 'ul']: items, ...(ordered && Number.isInteger(start) && start > 0 ? { start } : {}), ...(task ? { type: 'none' } : {}), fontSize: c.size, color, margin: [0, 0, 0, 4] };
  }
  return blocks(parseHtml(html), { size: base });
}

/** Mô tả dòng hàng (HTML hoặc văn bản thuần cũ) → nội dung pdfmake; rỗng nếu không có mô tả. */
export const descriptionToPdf = (desc: string, o: RichOpts = {}) => { const h = descHtml(desc); return h ? richToPdf(h, { base: 8, ...o }) : []; };
