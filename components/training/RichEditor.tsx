'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Link from '@tiptap/extension-link';
import TextAlign from '@tiptap/extension-text-align';
import TextStyle from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import FontFamily from '@tiptap/extension-font-family';
import Highlight from '@tiptap/extension-highlight';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';
import Youtube from '@tiptap/extension-youtube';
import { EmbedFrame } from './EmbedFrame';
import EmbedDialog from './EmbedDialog';
import ImageDialog, { type ImageAttrs } from './ImageDialog';
import { ImageX } from './ImageX';
import { TableStyle, type TableLook } from './TableStyle';
import TableDialog from './TableDialog';
import Placeholder from '@tiptap/extension-placeholder';
import CharacterCount from '@tiptap/extension-character-count';
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Code, Columns2, Eraser, FileCode2, Highlighter, ImagePlus, Indent, Italic, Link2, Link2Off, List, ListChecks, ListOrdered, Maximize2, Minimize2,
  Minus, Outdent, SlidersHorizontal, PaintBucket, Palette, Quote, Redo2, Rows2, Strikethrough, Subscript as SubIcon, Superscript as SupIcon, Table2, Trash2, Underline as UnderlineIcon, Undo2, Video, Merge, Split, PanelTop, Loader2,
} from 'lucide-react';
import { notify, promptDialog } from '@/components/ui/notify';
import { compressImage } from '@/lib/image-webp';
import { uploadToLibrary } from '@/lib/training-images-client';
import { MAX_HTML } from '@/lib/training-core';
import { DocStyle } from './DocStyle';

const FONTS: [string, string][] = [['Mặc định', ''], ['Arial', 'Arial, Helvetica, sans-serif'], ['Tahoma', 'Tahoma, Geneva, sans-serif'], ['Verdana', 'Verdana, Geneva, sans-serif'], ['Times New Roman', '"Times New Roman", Times, serif'], ['Georgia', 'Georgia, serif'], ['Courier New', '"Courier New", Courier, monospace']];
const SIZES = ['10px', '11px', '12px', '13px', '14px', '16px', '18px', '20px', '24px', '28px', '32px', '36px', '48px'];
const LINES = ['1', '1.15', '1.5', '1.75', '2', '2.5'];
const COLORS = ['#000000', '#434343', '#666666', '#999999', '#cccccc', '#ffffff', '#dc2626', '#ea580c', '#d97706', '#ca8a04', '#16a34a', '#059669', '#0891b2', '#2563eb', '#4f46e5', '#7c3aed', '#c026d3', '#db2777', '#fecaca', '#fed7aa', '#fef08a', '#bbf7d0', '#a5f3fc', '#bfdbfe', '#ddd6fe', '#fbcfe8'];

const sel = 'h-8 rounded-md border border-slate-200 bg-white px-1.5 text-xs text-slate-700 outline-none focus:border-blue-500';
function Btn({ title, active, disabled, onClick, children }: { title: string; active?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" title={title} aria-label={title} aria-pressed={active} disabled={disabled} onMouseDown={e => e.preventDefault()} onClick={onClick}
    className={`grid h-8 w-8 shrink-0 place-items-center rounded-md text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent ${active ? 'bg-blue-100 text-blue-700 hover:bg-blue-100' : ''}`}>{children}</button>;
}
const Sep = () => <span className="mx-0.5 h-5 w-px shrink-0 bg-slate-200" aria-hidden />;

function Palette_({ title, icon, current, onPick, onClear }: { title: string; icon: ReactNode; current?: string; onPick: (c: string) => void; onClear: () => void }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; const f = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); }; document.addEventListener('mousedown', f); return () => document.removeEventListener('mousedown', f); }, [open]);
  return (<div ref={box} className="relative shrink-0"><button type="button" title={title} aria-label={title} aria-expanded={open} onMouseDown={e => e.preventDefault()} onClick={() => setOpen(o => !o)} className="grid h-8 w-8 place-items-center rounded-md text-slate-600 hover:bg-slate-100">
    <span className="relative">{icon}<span className="absolute -bottom-1 left-0 h-[3px] w-full rounded" style={{ background: current || '#cbd5e1' }} /></span></button>
    {open && <div className="absolute left-0 top-9 z-30 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
      <div className="grid grid-cols-6 gap-1">{COLORS.map(c => <button key={c} type="button" aria-label={c} onMouseDown={e => e.preventDefault()} onClick={() => { onPick(c); setOpen(false); }} className="h-7 w-7 rounded border border-slate-200" style={{ background: c }} />)}</div>
      <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-100 pt-2"><label className="flex items-center gap-1.5 text-xs text-slate-600">Tùy chọn<input type="color" className="h-7 w-9 cursor-pointer rounded border border-slate-200" onChange={e => onPick(e.target.value)} /></label>
        <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => { onClear(); setOpen(false); }} className="rounded-md px-2 py-1 text-xs text-slate-600 hover:bg-slate-100">Bỏ màu</button></div></div>}</div>);
}

function Toolbar({ editor, onImageDialog, onImageEdit, onEmbedDialog, onTableDialog, compact, full, onFull }: { editor: Editor; onImageDialog: () => void; onImageEdit: () => void; onEmbedDialog: () => void; onTableDialog: () => void; compact: boolean; full: boolean; onFull: () => void }) {
  const c = () => editor.chain().focus();
  const ts = editor.getAttributes('textStyle') as { color?: string; fontFamily?: string; fontSize?: string }, hl = (editor.getAttributes('highlight') as { color?: string }).color;
  const level = ([1, 2, 3, 4] as const).find(l => editor.isActive('heading', { level: l })), blockAttr = (editor.getAttributes('heading').lineHeight ?? editor.getAttributes('paragraph').lineHeight ?? '') as string;
  const inList = editor.isActive('listItem') || editor.isActive('taskItem'), inTable = editor.isActive('table');
  async function setLink() {
    const cur = (editor.getAttributes('link') as { href?: string }).href ?? '';
    const v = await promptDialog({ title: 'Chèn liên kết', message: 'Nhập địa chỉ (để trống để gỡ liên kết).', placeholder: 'https://…', initial: cur }); if (v === null) return;
    const u = v.trim(); if (!u) { c().extendMarkRange('link').unsetLink().run(); return; }
    const href = /^(https?:|mailto:|tel:)/i.test(u) ? u : /^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(u) ? `mailto:${u}` : `https://${u}`;
    if (editor.state.selection.empty && !editor.isActive('link')) editor.chain().focus().insertContent({ type: 'text', text: u, marks: [{ type: 'link', attrs: { href } }] }).run();
    else c().extendMarkRange('link').setLink({ href }).run();
  }
  const sink = () => (inList ? c().sinkListItem(editor.isActive('taskItem') ? 'taskItem' : 'listItem').run() : c().indentBlock().run());
  const lift = () => (inList ? c().liftListItem(editor.isActive('taskItem') ? 'taskItem' : 'listItem').run() : c().outdentBlock().run());
  return (<div className="sticky top-0 z-20 border-b border-slate-200 bg-slate-50/95 backdrop-blur">
    <div className="flex flex-wrap items-center gap-0.5 p-1.5" role="toolbar" aria-label="Công cụ soạn thảo">
      <Btn title="Hoàn tác (Ctrl+Z)" disabled={!editor.can().undo()} onClick={() => c().undo().run()}><Undo2 size={16} /></Btn>
      <Btn title="Làm lại (Ctrl+Y)" disabled={!editor.can().redo()} onClick={() => c().redo().run()}><Redo2 size={16} /></Btn><Sep />
      <select aria-label="Kiểu đoạn văn" className={`${sel} w-28`} value={level ?? 'p'} onChange={e => (e.target.value === 'p' ? c().setParagraph().run() : c().setHeading({ level: Number(e.target.value) as 1 | 2 | 3 | 4 }).run())}>
        <option value="p">Văn bản</option>{[1, 2, 3, 4].map(l => <option key={l} value={l}>Tiêu đề {l}</option>)}</select>
      <select aria-label="Phông chữ" className={`${sel} w-28`} value={FONTS.find(f => f[1] === ts.fontFamily)?.[1] ?? ''} onChange={e => (e.target.value ? c().setFontFamily(e.target.value).run() : c().unsetFontFamily().run())}>
        {FONTS.map(([n, v]) => <option key={n} value={v}>{n}</option>)}</select>
      <select aria-label="Cỡ chữ" className={`${sel} w-[4.5rem]`} value={ts.fontSize ?? ''} onChange={e => (e.target.value ? c().setFontSize(e.target.value).run() : c().unsetFontSize().run())}>
        <option value="">Cỡ chữ</option>{SIZES.map(s => <option key={s} value={s}>{s.replace('px', '')}</option>)}</select><Sep />
      <Btn title="In đậm (Ctrl+B)" active={editor.isActive('bold')} onClick={() => c().toggleBold().run()}><Bold size={16} /></Btn>
      <Btn title="In nghiêng (Ctrl+I)" active={editor.isActive('italic')} onClick={() => c().toggleItalic().run()}><Italic size={16} /></Btn>
      <Btn title="Gạch chân (Ctrl+U)" active={editor.isActive('underline')} onClick={() => c().toggleUnderline().run()}><UnderlineIcon size={16} /></Btn>
      <Btn title="Gạch ngang" active={editor.isActive('strike')} onClick={() => c().toggleStrike().run()}><Strikethrough size={16} /></Btn>
      <Btn title="Chỉ số dưới" active={editor.isActive('subscript')} onClick={() => c().toggleSubscript().run()}><SubIcon size={16} /></Btn>
      <Btn title="Chỉ số trên" active={editor.isActive('superscript')} onClick={() => c().toggleSuperscript().run()}><SupIcon size={16} /></Btn>
      <Palette_ title="Màu chữ" icon={<Palette size={16} />} current={ts.color} onPick={v => c().setColor(v).run()} onClear={() => c().unsetColor().run()} />
      <Palette_ title="Tô nền chữ" icon={<Highlighter size={16} />} current={hl} onPick={v => c().setHighlight({ color: v }).run()} onClear={() => c().unsetHighlight().run()} />
      <Btn title="Xóa định dạng" onClick={() => c().unsetAllMarks().clearNodes().run()}><Eraser size={16} /></Btn><Sep />
      <Btn title="Căn trái" active={editor.isActive({ textAlign: 'left' })} onClick={() => c().setTextAlign('left').run()}><AlignLeft size={16} /></Btn>
      <Btn title="Căn giữa" active={editor.isActive({ textAlign: 'center' })} onClick={() => c().setTextAlign('center').run()}><AlignCenter size={16} /></Btn>
      <Btn title="Căn phải" active={editor.isActive({ textAlign: 'right' })} onClick={() => c().setTextAlign('right').run()}><AlignRight size={16} /></Btn>
      <Btn title="Căn đều hai bên" active={editor.isActive({ textAlign: 'justify' })} onClick={() => c().setTextAlign('justify').run()}><AlignJustify size={16} /></Btn>
      <select aria-label="Giãn dòng" className={`${sel} w-[4.25rem]`} value={blockAttr} onChange={e => (e.target.value ? c().setLineHeight(e.target.value).run() : c().unsetLineHeight().run())}>
        <option value="">Giãn dòng</option>{LINES.map(l => <option key={l} value={l}>{l}</option>)}</select><Sep />
      <Btn title="Danh sách gạch đầu dòng" active={editor.isActive('bulletList')} onClick={() => c().toggleBulletList().run()}><List size={16} /></Btn>
      <Btn title="Danh sách đánh số" active={editor.isActive('orderedList')} onClick={() => c().toggleOrderedList().run()}><ListOrdered size={16} /></Btn>
      <Btn title="Danh sách việc cần làm (tick)" active={editor.isActive('taskList')} onClick={() => c().toggleTaskList().run()}><ListChecks size={16} /></Btn>
      <Btn title="Giảm thụt lề" onClick={lift}><Outdent size={16} /></Btn>
      <Btn title="Tăng thụt lề" onClick={sink}><Indent size={16} /></Btn><Sep />
      <Btn title="Trích dẫn" active={editor.isActive('blockquote')} onClick={() => c().toggleBlockquote().run()}><Quote size={16} /></Btn>
      <Btn title="Đường kẻ ngang" onClick={() => c().setHorizontalRule().run()}><Minus size={16} /></Btn>
      <Btn title="Mã (trong dòng)" active={editor.isActive('code')} onClick={() => c().toggleCode().run()}><Code size={16} /></Btn>
      <Btn title="Khối mã (nền tối, có nhãn MÃ CODE)" active={editor.isActive('codeBlock')} onClick={() => { const on = !editor.isActive('codeBlock'); c().toggleCodeBlock().run(); if (on) notify.info('Nhập hoặc dán đoạn code vào khung nền tối có nhãn MÃ CODE. Bấm lại nút này để thoát khối mã.', 'Đã chèn khối mã', 4000); }}><FileCode2 size={16} /></Btn><Sep />
      <Btn title="Chèn / sửa liên kết" active={editor.isActive('link')} onClick={setLink}><Link2 size={16} /></Btn>
      <Btn title="Gỡ liên kết" disabled={!editor.isActive('link')} onClick={() => c().extendMarkRange('link').unsetLink().run()}><Link2Off size={16} /></Btn>
      {!compact && <><Btn title="Chèn ảnh (tự nén WebP)" onClick={onImageDialog}><ImagePlus size={16} /></Btn>
      {editor.isActive('image') && <Btn title="Thuộc tính ảnh (kích thước, căn lề, chú thích)" active onClick={onImageEdit}><SlidersHorizontal size={16} /></Btn>}
      <Btn title="Chèn bảng 3×3" onClick={() => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><Table2 size={16} /></Btn>
      <Btn title="Chèn video / khung nhúng (YouTube, Google Maps, Docs…)" onClick={onEmbedDialog}><Video size={16} /></Btn><Sep />
      <Btn title={full ? 'Thu nhỏ' : 'Toàn màn hình'} active={full} onClick={onFull}>{full ? <Minimize2 size={16} /> : <Maximize2 size={16} />}</Btn></>}
    </div>
    {!compact && inTable && <div className="flex flex-wrap items-center gap-0.5 border-t border-slate-200 bg-blue-50/60 p-1.5" role="toolbar" aria-label="Công cụ bảng">
      <span className="mr-1 px-1 text-[11px] font-semibold uppercase tracking-wide text-blue-700">Bảng</span>
      <Btn title="Thêm hàng phía trên" onClick={() => c().addRowBefore().run()}><Rows2 size={16} className="rotate-180" /></Btn>
      <Btn title="Thêm hàng phía dưới" onClick={() => c().addRowAfter().run()}><Rows2 size={16} /></Btn>
      <Btn title="Xóa hàng" onClick={() => c().deleteRow().run()}><Trash2 size={16} /></Btn><Sep />
      <Btn title="Thêm cột bên trái" onClick={() => c().addColumnBefore().run()}><Columns2 size={16} className="rotate-180" /></Btn>
      <Btn title="Thêm cột bên phải" onClick={() => c().addColumnAfter().run()}><Columns2 size={16} /></Btn>
      <Btn title="Xóa cột" onClick={() => c().deleteColumn().run()}><Trash2 size={16} className="rotate-90" /></Btn><Sep />
      <Btn title="Gộp ô đã chọn" disabled={!editor.can().mergeCells()} onClick={() => c().mergeCells().run()}><Merge size={16} /></Btn>
      <Btn title="Tách ô" disabled={!editor.can().splitCell()} onClick={() => c().splitCell().run()}><Split size={16} /></Btn>
      <Btn title="Thiết kế bảng (mẫu, màu, tô nền ô)" onClick={onTableDialog}><PaintBucket size={16} /></Btn>
      <Btn title="Bật/tắt hàng tiêu đề" onClick={() => c().toggleHeaderRow().run()}><PanelTop size={16} /></Btn><Sep />
      <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => c().deleteTable().run()} className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-red-600 hover:bg-red-50"><Trash2 size={14} />Xóa bảng</button></div>}
  </div>);
}

function readImg(ed: Editor): ImageAttrs | null {
  if (!ed.isActive('image')) return null; const a = ed.getAttributes('image') as Partial<ImageAttrs>;
  return a.src ? { src: a.src, alt: a.alt ?? '', width: a.width ?? null, height: a.height ?? null, align: a.align ?? 'none', caption: a.caption ?? '' } : null;
}

/** Trình soạn thảo kiểu Word (Tiptap): 40+ công cụ, ảnh tự nén WebP. Không điều khiển từ ngoài: `initialHtml` chỉ dùng khi khởi tạo. */
/** `compact`: bản gọn cho ô mô tả (báo giá…): đủ công cụ định dạng chữ, đoạn, danh sách, màu, liên kết; không có ảnh, bảng, video/khung nhúng, toàn màn hình. */
export default function RichEditor({ initialHtml, onChange, placeholder = 'Bắt đầu soạn nội dung tài liệu…', compact = false, maxChars }: { initialHtml: string; onChange: (html: string) => void; placeholder?: string; compact?: boolean; maxChars?: number }) {
  const [busy, setBusy] = useState(false), [imgOpen, setImgOpen] = useState(false), [embedOpen, setEmbedOpen] = useState(false), [tableOpen, setTableOpen] = useState(false), [imgEdit, setImgEdit] = useState<ImageAttrs | null>(null), [full, setFull] = useState(false), editorRef = useRef<Editor | null>(null);
  async function addImages(files: FileList | File[] | null, at?: number) {
    const ed = editorRef.current; if (!ed || !files) return; const list = Array.from(files).filter(f => f.type.startsWith('image/')); if (!list.length) return;
    setBusy(true);
    try {
      for (const f of list) {
        let src: string, bytes: number, type: string;
        try { const u = await uploadToLibrary(f, null); src = u.src; bytes = u.compressed.bytes; type = u.compressed.type; }
        catch { const r = await compressImage(f); src = r.dataUrl; bytes = r.bytes; type = r.type; } // không lưu được vào thư viện → nhúng thẳng
        const chain = ed.chain().focus(); (at === undefined ? chain : chain.setTextSelection(at)).setImage({ src, alt: f.name.replace(/\.[^.]+$/, '') }).run();
        notify.info(`Đã nén ảnh còn ${Math.max(1, Math.round(bytes / 1024))} KB (${type === 'image/webp' ? 'WebP' : 'JPEG'}).`, 'Chèn ảnh', 2500);
      }
      if (ed.getHTML().length > MAX_HTML * 0.85) notify.warning('Nội dung sắp chạm giới hạn dung lượng (khoảng 900 KB). Nên giảm bớt ảnh.', 'Dung lượng', 5000);
    } catch (e) { notify.error(e instanceof Error ? e.message : 'Không chèn được ảnh.', 'Chèn ảnh thất bại'); } finally { setBusy(false); }
  }
  const editor = useEditor({
    immediatelyRender: false, shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3, 4] } }), Underline, Link.configure({ openOnClick: false, autolink: true, HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' } }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }), TextStyle, Color, FontFamily, Highlight.configure({ multicolor: true }), Subscript, Superscript, DocStyle,
      TaskList, TaskItem.configure({ nested: true }), Placeholder.configure({ placeholder }), CharacterCount,
      ...(compact ? [] : [Table.configure({ resizable: true }), TableRow, TableHeader, TableCell, ImageX.configure({ allowBase64: true }), Youtube.configure({ nocookie: true, width: 640, height: 360 }), EmbedFrame, TableStyle]),
    ],
    content: initialHtml,
    editorProps: {
      attributes: { class: `doc-body ProseMirror ${compact ? 'min-h-[220px]' : 'min-h-[320px]'} px-4 py-3 outline-none`, 'aria-label': 'Nội dung tài liệu' },
      handleDoubleClickOn: (_v, _p, node) => { if (node.type.name !== 'image') return false; const ed = editorRef.current; if (ed) setImgEdit(readImg(ed)); return true; },
      handlePaste: (_v, e) => { if (compact) return false; const fs = Array.from(e.clipboardData?.files ?? []).filter(f => f.type.startsWith('image/')); if (!fs.length) return false; void addImages(fs); return true; },
      handleDrop: (v, e) => { if (compact) return false; const fs = Array.from(e.dataTransfer?.files ?? []).filter(f => f.type.startsWith('image/')); if (!fs.length) return false; const pos = v.posAtCoords({ left: e.clientX, top: e.clientY })?.pos; void addImages(fs, pos); return true; },
    },
    onUpdate: ({ editor: ed }) => onChange(ed.getHTML()),
  });
  useEffect(() => { editorRef.current = editor; }, [editor]);
  useEffect(() => { if (!full) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setFull(false); }; document.addEventListener('keydown', k); document.body.style.overflow = 'hidden'; return () => { document.removeEventListener('keydown', k); document.body.style.overflow = ''; }; }, [full]);
  if (!editor) return <div className="grid h-72 place-items-center rounded-xl border border-slate-200 bg-white text-sm text-slate-500"><Loader2 size={18} className="mr-2 inline animate-spin" />Đang tải trình soạn thảo…</div>;
  const words = (editor.storage.characterCount as { words: () => number; characters: () => number }), kb = Math.round(editor.getHTML().length / 1024), limit = maxChars ?? MAX_HTML, used = editor.getHTML().length;
  return (<div className={`flex flex-col overflow-hidden border border-slate-200 bg-white ${full ? 'fixed inset-0 z-[45] rounded-none' : 'rounded-xl shadow-sm'}`}>
    <Toolbar editor={editor} onImageDialog={() => setImgOpen(true)} onImageEdit={() => setImgEdit(readImg(editor))} onEmbedDialog={() => setEmbedOpen(true)} onTableDialog={() => setTableOpen(true)} compact={compact} full={full} onFull={() => setFull(f => !f)} />
    <div className={`${full ? 'flex-1' : 'max-h-[70vh]'} overflow-y-auto`}><EditorContent editor={editor} /></div>
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-500"><span>{words.words().toLocaleString('vi-VN')} từ · {words.characters().toLocaleString('vi-VN')} ký tự</span>
      <span className={used > limit * 0.8 ? (used > limit ? 'font-semibold text-red-600' : 'font-semibold text-amber-600') : ''}>{compact ? `Dung lượng định dạng: ${used.toLocaleString('vi-VN')} / ${limit.toLocaleString('vi-VN')} ký tự` : `Dung lượng: ${kb.toLocaleString('vi-VN')} / ${Math.round(MAX_HTML / 1024)} KB`}</span></div>
    {imgOpen && <ImageDialog onClose={() => setImgOpen(false)} onInsert={imgs => { const ch = editor.chain().focus(); for (const im of imgs) ch.insertContent({ type: 'image', attrs: im }); ch.run(); if (editor.getHTML().length > MAX_HTML * 0.85) notify.warning('Nội dung sắp chạm giới hạn dung lượng (khoảng 900 KB). Nên giảm bớt ảnh.', 'Dung lượng', 5000); }} />}
    {imgEdit && <ImageDialog edit={imgEdit} onClose={() => setImgEdit(null)} onInsert={() => undefined} onUpdate={a => { editor.chain().focus().updateAttributes('image', a).run(); }} />}
    {embedOpen && <EmbedDialog onClose={() => setEmbedOpen(false)} onInsert={r => { const ch = editor.chain().focus(); if (r.kind === 'youtube') ch.setYoutubeVideo({ src: r.src }).run(); else ch.setEmbedFrame({ src: r.src, height: r.height }).run(); }} />}
    {tableOpen && <TableDialog initial={{ tstyle: 'grid', taccent: 'blue', banded: false, firstcol: false, ...(editor.getAttributes('table') as Partial<TableLook>) }} canShade={editor.isActive('table')} onClose={() => setTableOpen(false)} onApply={l => editor.chain().focus().setTableLook(l).run()} onShade={c => editor.chain().focus().setCellBg(c).run()} />}
  </div>);
}
