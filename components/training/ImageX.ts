import Image from '@tiptap/extension-image';

export const IMG_ALIGNS = ['none', 'left', 'center', 'right'] as const;
export type ImgAlign = (typeof IMG_ALIGNS)[number];
const imgOf = (el: HTMLElement) => (el.tagName === 'IMG' ? el : el.querySelector('img'));
const num = (v: string | null | undefined) => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= 5000 ? n : null; };

/** Ảnh có kích thước, căn lề (trái/giữa/phải) và chú thích. Xuất `<figure data-img data-align><img/><figcaption/></figure>`; ảnh cũ dạng `<img>` trần vẫn đọc được. */
export const ImageX = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      width: { default: null, rendered: false, parseHTML: (el: HTMLElement) => num(imgOf(el)?.getAttribute('width')) },
      height: { default: null, rendered: false, parseHTML: (el: HTMLElement) => num(imgOf(el)?.getAttribute('height')) },
      align: { default: 'none', rendered: false, parseHTML: (el: HTMLElement) => { const v = el.getAttribute('data-align') ?? ''; return (IMG_ALIGNS as readonly string[]).includes(v) ? v : 'none'; } },
      caption: { default: '', rendered: false, parseHTML: (el: HTMLElement) => (el.tagName === 'FIGURE' ? (el.querySelector('figcaption')?.textContent ?? '').slice(0, 300) : '') },
      src: { default: null, parseHTML: (el: HTMLElement) => imgOf(el)?.getAttribute('src') ?? null, rendered: false },
      alt: { default: null, parseHTML: (el: HTMLElement) => imgOf(el)?.getAttribute('alt') ?? null, rendered: false },
      title: { default: null, parseHTML: (el: HTMLElement) => imgOf(el)?.getAttribute('title') ?? null, rendered: false },
    };
  },
  parseHTML() { return [{ tag: 'figure[data-img]' }, { tag: 'img[src]' }]; },
  renderHTML({ node }) {
    const a = node.attrs as { src: string; alt?: string | null; title?: string | null; width?: number | null; height?: number | null; align?: string; caption?: string };
    const img: Record<string, string> = { src: a.src }; if (a.alt) img.alt = a.alt; if (a.title) img.title = a.title; if (a.width) img.width = String(a.width); if (a.height) img.height = String(a.height);
    const fig: Record<string, string> = { 'data-img': '1', 'data-align': a.align && a.align !== 'none' ? a.align : 'none' };
    return a.caption ? ['figure', fig, ['img', img], ['figcaption', {}, a.caption]] : ['figure', fig, ['img', img]];
  },
});
