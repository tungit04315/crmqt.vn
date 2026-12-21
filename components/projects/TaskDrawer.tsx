'use client';
import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, X } from 'lucide-react';
import TaskDetailView from '@/components/tasks/TaskDetailView';

const typing = (el: EventTarget | null) => { const e = el as HTMLElement | null; return !!e && (/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) || e.isContentEditable); };

/**
 * Khung chi tiết công việc trượt từ bên phải: danh sách phía sau giữ nguyên, thao tác xong không phải rời trang.
 * ids: thứ tự công việc đang hiển thị trong danh sách, dùng cho nút trước / sau và phím ← →.
 */
export default function TaskDrawer({ id, ids, onSelect, onClose, onChanged, backLabel }: { id: string; ids: string[]; onSelect: (id: string) => void; onClose: () => void; onChanged: () => void; backLabel: string }) {
  const idx = ids.indexOf(id), prev = idx > 0 ? ids[idx - 1] : null, next = idx >= 0 && idx < ids.length - 1 ? ids[idx + 1] : null;
  const live = useRef({ prev, next, onSelect, onClose }), body = useRef<HTMLDivElement>(null);
  useEffect(() => { live.current = { prev, next, onSelect, onClose }; });
  useEffect(() => { body.current?.scrollTo({ top: 0 }); }, [id]);
  useEffect(() => {
    const keep = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const key = (e: KeyboardEvent) => {
      // Đang mở hộp thoại (sửa, đổi trạng thái…) hoặc đang gõ: không bắt phím của khung
      if (document.querySelector('[aria-modal="true"]') || typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      const l = live.current;
      if (e.key === 'Escape') { e.preventDefault(); l.onClose(); }
      else if (e.key === 'ArrowLeft' && l.prev) { e.preventDefault(); l.onSelect(l.prev); }
      else if (e.key === 'ArrowRight' && l.next) { e.preventDefault(); l.onSelect(l.next); }
    };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = keep; };
  }, []);
  const nb = 'grid h-9 w-9 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:opacity-30 disabled:hover:bg-white';
  return (<div className="fixed inset-0 z-40" role="dialog" aria-label="Chi tiết công việc">
    <div className="drawer-fade absolute inset-0 bg-slate-950/40" onMouseDown={onClose} />
    <aside className="drawer-in absolute inset-y-0 right-0 flex w-full flex-col bg-slate-50 shadow-2xl shadow-slate-900/30 sm:w-[min(780px,92vw)]">
      <div className="flex items-center gap-2 border-b border-slate-200 bg-white px-3 py-2.5 sm:px-4">
        <button onClick={onClose} className="flex h-9 items-center gap-1 rounded-lg px-2 text-sm font-medium text-blue-700 hover:bg-blue-50"><ChevronLeft size={16} />{backLabel}</button>
        <div className="ml-auto flex items-center gap-1.5">
          {idx >= 0 && <span className="mr-1 text-xs tabular-nums text-slate-500">{idx + 1}/{ids.length}</span>}
          <button disabled={!prev} onClick={() => prev && onSelect(prev)} aria-label="Công việc trước" title="Công việc trước (←)" className={nb}><ChevronLeft size={16} /></button>
          <button disabled={!next} onClick={() => next && onSelect(next)} aria-label="Công việc sau" title="Công việc sau (→)" className={nb}><ChevronRight size={16} /></button>
          <a href={`/tasks/${id}`} target="_blank" rel="noopener noreferrer" aria-label="Mở ở tab mới" title="Mở ở tab mới" className={nb}><ExternalLink size={15} /></a>
          <button onClick={onClose} aria-label="Đóng" title="Đóng (Esc)" className={nb}><X size={16} /></button></div></div>
      <div ref={body} className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5"><TaskDetailView key={id} id={id} embedded onChanged={onChanged} onClosed={onClose} /></div>
    </aside></div>);
}
