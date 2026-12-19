import { Node } from '@tiptap/core';

declare module '@tiptap/core' {
  interface Commands<ReturnType> { embedFrame: { setEmbedFrame: (o: { src: string; height?: number }) => ReturnType } }
}
/** Khung nhúng cho dịch vụ ngoài YouTube (Vimeo, Google Maps/Docs/Slides/Sheets/Forms/Drive). Địa chỉ chỉ được lưu nếu nằm trong danh sách cho phép của bộ lọc HTML ở máy chủ. */
export const EmbedFrame = Node.create({
  name: 'embedFrame', group: 'block', atom: true, draggable: true,
  addAttributes() { return { src: { default: null }, height: { default: 400 } }; },
  parseHTML() {
    return [{ tag: 'div[data-embed-frame]', getAttrs: node => { const f = (node as HTMLElement).querySelector('iframe'), src = f?.getAttribute('src'); return src ? { src, height: Number(f?.getAttribute('height')) || 400 } : false; } }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', { 'data-embed-frame': '' }, ['iframe', { src: HTMLAttributes.src, width: '640', height: String(HTMLAttributes.height ?? 400), frameborder: '0', allowfullscreen: 'true', loading: 'lazy', sandbox: 'allow-scripts allow-same-origin allow-presentation allow-popups allow-forms' }]];
  },
  addCommands() { return { setEmbedFrame: o => ({ commands }) => commands.insertContent({ type: this.name, attrs: o }) }; },
});
