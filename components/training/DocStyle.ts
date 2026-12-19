import { Extension } from '@tiptap/core';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    docStyle: {
      setFontSize: (size: string) => ReturnType;
      unsetFontSize: () => ReturnType;
      setLineHeight: (v: string) => ReturnType;
      unsetLineHeight: () => ReturnType;
      indentBlock: () => ReturnType;
      outdentBlock: () => ReturnType;
    };
  }
}
const BLOCKS = ['paragraph', 'heading'], STEP = 24, MAX_LEVEL = 8;

/** Cỡ chữ (trên TextStyle), giãn dòng và thụt lề đoạn văn (đoạn, tiêu đề). Xuất ra style nội tuyến — bộ làm sạch HTML cho phép các thuộc tính này. */
export const DocStyle = Extension.create({
  name: 'docStyle',
  addGlobalAttributes() {
    return [
      { types: ['textStyle'], attributes: { fontSize: { default: null, parseHTML: (el: HTMLElement) => el.style.fontSize || null, renderHTML: (a: Record<string, unknown>) => (a.fontSize ? { style: `font-size: ${a.fontSize}` } : {}) } } },
      { types: BLOCKS, attributes: {
        lineHeight: { default: null, parseHTML: (el: HTMLElement) => el.style.lineHeight || null, renderHTML: (a: Record<string, unknown>) => (a.lineHeight ? { style: `line-height: ${a.lineHeight}` } : {}) },
        indent: { default: 0, parseHTML: (el: HTMLElement) => { const m = parseInt(el.style.marginLeft || '0', 10); return m > 0 ? Math.min(MAX_LEVEL, Math.round(m / STEP)) : 0; }, renderHTML: (a: Record<string, unknown>) => (a.indent ? { style: `margin-left: ${Number(a.indent) * STEP}px` } : {}) },
      } },
    ];
  },
  addCommands() {
    const each = (commands: { updateAttributes: (t: string, a: Record<string, unknown>) => boolean }, attrs: Record<string, unknown>) => BLOCKS.map(t => commands.updateAttributes(t, attrs)).some(Boolean);
    return {
      setFontSize: (size: string) => ({ chain }) => chain().setMark('textStyle', { fontSize: size }).run(),
      unsetFontSize: () => ({ chain }) => chain().setMark('textStyle', { fontSize: null }).removeEmptyTextStyle().run(),
      setLineHeight: (v: string) => ({ commands }) => each(commands, { lineHeight: v }),
      unsetLineHeight: () => ({ commands }) => each(commands, { lineHeight: null }),
      indentBlock: () => ({ editor, commands }) => { const t = editor.isActive('heading') ? 'heading' : 'paragraph', cur = Number(editor.getAttributes(t).indent ?? 0); return cur < MAX_LEVEL ? commands.updateAttributes(t, { indent: cur + 1 }) : false; },
      outdentBlock: () => ({ editor, commands }) => { const t = editor.isActive('heading') ? 'heading' : 'paragraph', cur = Number(editor.getAttributes(t).indent ?? 0); return cur > 0 ? commands.updateAttributes(t, { indent: cur - 1 }) : false; },
    };
  },
});
