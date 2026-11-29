'use client';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Search, X } from 'lucide-react';

/** Bộ lọc chọn một mục có ô tìm kiếm (dùng khi danh sách dài như khách hàng). `options` do trang cung cấp nên không phát sinh truy vấn thêm. */
export default function OptionFilter({ value, options, onChange, icon, allLabel, placeholder, ariaLabel }: { value: string; options: { id: string; name: string }[]; onChange: (id: string) => void; icon?: ReactNode; allLabel: string; placeholder: string; ariaLabel: string }) {
  const [open, setOpen] = useState(false), [q, setQ] = useState(''), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); }, esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  const list = useMemo(() => options.filter(o => !q || o.name.toLowerCase().includes(q.toLowerCase())).slice(0, 50), [options, q]);
  const cur = options.find(o => o.id === value);
  return (
    <div ref={box} className="relative">
      <div className={`flex h-9 items-center rounded-lg border bg-white text-sm shadow-sm ${value ? 'border-blue-400 text-blue-700' : 'border-slate-200 text-slate-700'}`}>
        <button type="button" onClick={() => setOpen(o => !o)} aria-label={ariaLabel} aria-haspopup="listbox" aria-expanded={open} className="flex h-full max-w-[240px] items-center gap-1.5 px-3">{icon}<span className="truncate">{value ? cur?.name ?? '…' : allLabel}</span></button>
        {value && <button type="button" onClick={() => onChange('')} aria-label="Bỏ lọc" className="h-full px-2 text-slate-400 hover:text-red-600"><X size={14} /></button>}
      </div>
      {open && <div className="absolute left-0 z-30 mt-1 w-80 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
        <div className="relative"><Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" /><input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="h-9 w-full rounded-lg border border-slate-200 pl-8 text-sm outline-none focus:border-blue-500" /></div>
        <div role="listbox" className="mt-1 max-h-64 overflow-auto text-sm">
          <button type="button" role="option" aria-selected={!value} onClick={() => { onChange(''); setOpen(false); setQ(''); }} className="w-full rounded-md p-2 text-left text-slate-500 hover:bg-slate-50">{allLabel}</button>
          {list.map(o => <button type="button" role="option" aria-selected={o.id === value} key={o.id} onClick={() => { onChange(o.id); setOpen(false); setQ(''); }} className={`w-full truncate rounded-md p-2 text-left hover:bg-slate-50 ${o.id === value ? 'font-medium text-blue-700' : ''}`}>{o.name}</button>)}
          {!list.length && <p className="p-3 text-xs text-slate-500">Không tìm thấy.</p>}
          {options.length > 50 && !q && <p className="p-2 text-center text-[11px] text-slate-400">Hiển thị 50 mục đầu — gõ để tìm thêm.</p>}
        </div></div>}
    </div>
  );
}
