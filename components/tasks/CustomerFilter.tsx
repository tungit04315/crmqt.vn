'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Building2, Search, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { listCustomers } from '@/lib/customers';
import type { Customer } from '@/types/customer';

/** Bộ lọc công việc theo khách hàng: gõ để tìm (tên, mã, SĐT, MST), chọn một khách hàng; máy chủ lọc theo customerId. */
export default function CustomerFilter({ value, label, onChange }: { value: string; label: string; onChange: (id: string, label: string) => void }) {
  const { profile } = useAuth();
  const [rows, setRows] = useState<Customer[] | null>(null), [q, setQ] = useState(''), [open, setOpen] = useState(false), [err, setErr] = useState(false), box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open && !rows && profile) listCustomers(profile.organizationId).then(setRows).catch(() => setErr(true)); }, [open, rows, profile]);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); }, esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  const list = useMemo(() => (rows ?? []).filter(c => !q || [c.name, c.code, c.phone, c.taxCode].some(x => x?.toLowerCase().includes(q.toLowerCase()))).slice(0, 8), [rows, q]);
  return (
    <div ref={box} className="relative">
      <div className={`flex h-9 items-center rounded-lg border bg-white text-xs ${value ? 'border-blue-400 text-blue-700' : 'border-slate-200 text-slate-700'}`}>
        <button type="button" onClick={() => setOpen(o => !o)} aria-haspopup="listbox" aria-expanded={open} className="flex h-full max-w-[220px] items-center gap-1.5 px-2.5"><Building2 size={14} className="shrink-0" /><span className="truncate">{value ? label : 'Mọi khách hàng'}</span></button>
        {value && <button type="button" onClick={() => onChange('', '')} aria-label="Bỏ lọc khách hàng" className="h-full px-2 text-slate-400 hover:text-red-600"><X size={13} /></button>}
      </div>
      {open && <div className="absolute left-0 z-30 mt-1 w-80 rounded-lg border border-slate-200 bg-white p-2 shadow-lg">
        <div className="relative"><Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" /><input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Tìm tên, mã, SĐT, MST…" aria-label="Tìm khách hàng" className="h-9 w-full rounded-md border border-slate-200 pl-8 text-xs outline-none focus:border-blue-500" /></div>
        <div role="listbox" className="mt-1 max-h-60 overflow-auto text-sm">
          {err && <p className="p-3 text-xs text-red-500">Không tải được danh sách khách hàng.</p>}
          {!rows && !err && <p className="p-3 text-xs text-slate-500">Đang tải…</p>}
          {list.map(c => <button type="button" role="option" aria-selected={c.id === value} key={c.id} onClick={() => { onChange(c.id, c.name); setOpen(false); setQ(''); }} className="flex w-full items-center gap-2 rounded-md p-2 text-left hover:bg-slate-50"><b className="text-xs">{c.code}</b><span className="flex-1 truncate">{c.name}</span></button>)}
          {rows && !list.length && <p className="p-3 text-xs text-slate-500">Không tìm thấy khách hàng.</p>}
        </div></div>}
    </div>
  );
}
