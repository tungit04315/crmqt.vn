'use client';
import { useState } from 'react';
import { CheckCircle2, Code2, Link2, ShieldCheck, TriangleAlert } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { EMBED_PROVIDERS, embedInfo } from '@/lib/training-sanitize';

export interface EmbedResult { kind: 'youtube' | 'frame'; src: string; height: number }
const YT_URL = /^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?|shorts\/|live\/|embed\/)|youtu\.be\/)/i;
const HEIGHTS = [300, 400, 500, 600, 800];

/** Đọc nội dung người dùng dán: đường dẫn YouTube/dịch vụ hỗ trợ, hoặc cả đoạn mã <iframe …>. */
export function parseEmbedInput(text: string, tab: 'link' | 'code'): { ok: true; kind: 'youtube' | 'frame'; src: string; label: string; height?: number } | { ok: false; error: string } | null {
  const t = text.trim(); if (!t) return null;
  let src = t, height: number | undefined;
  if (tab === 'code') {
    const m = /<iframe[^>]*?\ssrc\s*=\s*(?:"([^"]+)"|'([^']+)')/i.exec(t); if (!m) return { ok: false, error: 'Chưa thấy thuộc tính src trong mã. Hãy dán nguyên đoạn <iframe …></iframe> do dịch vụ cung cấp.' };
    src = (m[1] ?? m[2]).trim(); const h = /\sheight\s*=\s*["']?(\d{2,4})/i.exec(t); if (h) height = Math.min(2000, Math.max(100, Number(h[1])));
  }
  if (YT_URL.test(src)) return { ok: true, kind: 'youtube', src: /^https?:/i.test(src) ? src : `https://${src}`, label: 'YouTube' };
  const info = embedInfo(src);
  if (info) return { ok: true, kind: info.kind, src, label: info.label, height };
  return { ok: false, error: tab === 'link' ? 'Đường dẫn này chưa nhúng được. Với Google Maps, Docs, Slides, Drive… hãy chọn Chia sẻ → Nhúng rồi dán mã vào tab “Mã nhúng”.' : `Nguồn khung này chưa được hỗ trợ. Hỗ trợ: ${EMBED_PROVIDERS.join(', ')}.` };
}

export default function EmbedDialog({ onClose, onInsert }: { onClose: () => void; onInsert: (r: EmbedResult) => void }) {
  const [tab, setTab] = useState<'link' | 'code'>('link'), [text, setText] = useState(''), [height, setHeight] = useState(400);
  const r = parseEmbedInput(text, tab), good = r && r.ok ? r : null, h = good?.height ?? height;
  const submit = () => { if (good) { onInsert({ kind: good.kind, src: good.src, height: h }); onClose(); } };
  return (<Modal title="Chèn video / khung nhúng" onClose={onClose}>
    <div className="space-y-4">
      <div role="tablist" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
        {([['link', 'Dán đường dẫn', Link2], ['code', 'Dán mã nhúng (iframe)', Code2]] as const).map(([k, label, Icon]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setText(''); }}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium ${tab === k ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-800'}`}><Icon size={15} />{label}</button>)}</div>
      {tab === 'link'
        ? <label className="block text-sm font-medium text-slate-700">Đường dẫn video YouTube<input autoFocus value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') submit(); }} placeholder="https://www.youtube.com/watch?v=…" className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" /></label>
        : <label className="block text-sm font-medium text-slate-700">Mã nhúng (iframe)<textarea autoFocus value={text} onChange={e => setText(e.target.value)} rows={5} spellCheck={false} placeholder={'<iframe src="https://www.google.com/maps/embed?pb=…" width="600" height="450"></iframe>'}
          className="mt-1 w-full rounded-lg border border-slate-300 p-3 font-mono text-xs outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" /></label>}
      {r && (r.ok
        ? <p className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 size={16} className="shrink-0" />Nhận diện: <b>{r.label}</b></p>
        : <p role="alert" className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"><TriangleAlert size={16} className="mt-0.5 shrink-0" />{r.error}</p>)}
      {good?.kind === 'frame' && <label className="flex items-center gap-3 text-sm text-slate-700">Chiều cao khung<select value={h} onChange={e => setHeight(Number(e.target.value))} className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm">{[...new Set([...HEIGHTS, h])].sort((a, b) => a - b).map(x => <option key={x} value={x}>{x}px</option>)}</select></label>}
      <p className="flex items-start gap-2 text-xs text-slate-500"><ShieldCheck size={14} className="mt-0.5 shrink-0 text-slate-400" />Để an toàn, chỉ nhúng từ: {EMBED_PROVIDERS.join(', ')}. Khung từ nguồn khác sẽ bị loại bỏ khi lưu.</p>
      <div className="flex justify-end gap-2 pt-1"><button type="button" onClick={onClose} className="h-10 rounded-lg border border-slate-200 px-4 text-sm text-slate-700 hover:bg-slate-50">Hủy</button>
        <button type="button" disabled={!good} onClick={submit} className="h-10 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-40">Chèn vào bài</button></div>
    </div></Modal>);
}
