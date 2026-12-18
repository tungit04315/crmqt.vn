'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Search, X } from 'lucide-react';
import { api } from '@/lib/api';
import { MIN_QUERY } from '@/lib/search-core';
import type { SearchGroup } from '@/lib/server/search';

/** Thanh tìm kiếm trên đầu trang: gõ ≥ 2 ký tự → gợi ý theo nhóm (khách hàng, hợp đồng, cơ hội, công việc) theo quyền của người dùng. Enter mở kết quả đầu; ↑/↓ chọn; Esc đóng. */
export default function GlobalSearch() {
  const router = useRouter(), box = useRef<HTMLDivElement>(null), seq = useRef(0);
  const [q, setQ] = useState(''), [groups, setGroups] = useState<SearchGroup[] | null>(null), [busy, setBusy] = useState(false), [open, setOpen] = useState(false), [err, setErr] = useState(false), [cur, setCur] = useState(0);
  const flat = (groups ?? []).flatMap(g => g.hits);
  useEffect(() => {
    const term = q.trim();
    if (term.length < MIN_QUERY) { seq.current++; setGroups(null); setBusy(false); setErr(false); return; }
    const id = ++seq.current; setBusy(true);
    const t = setTimeout(() => {
      api<{ groups: SearchGroup[] }>(`/api/search?q=${encodeURIComponent(term)}`).then(r => { if (id === seq.current) { setGroups(r.groups); setErr(false); setCur(0); } }).catch(() => { if (id === seq.current) { setGroups(null); setErr(true); } }).finally(() => { if (id === seq.current) setBusy(false); });
    }, 300);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => { const down = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); }; document.addEventListener('mousedown', down); return () => document.removeEventListener('mousedown', down); }, []);
  const go = (href: string) => { setOpen(false); setQ(''); setGroups(null); router.push(href); };
  function key(e: React.KeyboardEvent) {
    if (e.key === 'Escape') { setOpen(false); (e.target as HTMLElement).blur(); }
    else if (e.key === 'ArrowDown' && flat.length) { e.preventDefault(); setCur(c => (c + 1) % flat.length); }
    else if (e.key === 'ArrowUp' && flat.length) { e.preventDefault(); setCur(c => (c - 1 + flat.length) % flat.length); }
    else if (e.key === 'Enter' && flat[cur]) { e.preventDefault(); go(flat[cur].href); }
  }
  let n = -1;
  const showPanel = open && q.trim().length >= MIN_QUERY;
  return (<div className="relative min-w-0 max-w-xl flex-1" ref={box}>
    <Search size={16} className="absolute left-3 top-2.5 text-slate-400" />
    <input value={q} onChange={e => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={key} role="combobox" aria-expanded={showPanel} aria-controls="global-search-list" aria-label="Tìm kiếm" placeholder="Tìm kiếm khách hàng, hợp đồng, công việc..." maxLength={80}
      className="h-9 w-full rounded-lg bg-slate-100 pl-9 pr-9 text-sm outline-none focus:ring-2 focus:ring-blue-200" />
    {busy ? <Loader2 size={15} className="absolute right-3 top-2.5 animate-spin text-slate-400" /> : q && <button onClick={() => { setQ(''); setGroups(null); }} aria-label="Xóa" className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"><X size={15} /></button>}
    {showPanel && <div id="global-search-list" role="listbox" className="absolute left-0 right-0 top-11 z-30 max-h-[70vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
      {err ? <p className="p-3 text-sm text-red-600">Không tìm được. Vui lòng thử lại.</p> : groups === null ? <p className="p-3 text-sm text-slate-400">Đang tìm…</p> : groups.length === 0 ? <p className="p-3 text-sm text-slate-500">Không có kết quả cho “{q.trim()}”.</p> :
        groups.map(g => <div key={g.key} className="mb-1"><div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{g.label}{g.more && <span className="ml-1 font-normal normal-case">· còn nữa, hãy gõ cụ thể hơn</span>}</div>
          {g.hits.map(h => { n++; const i = n; return <button key={h.id} role="option" aria-selected={i === cur} onMouseEnter={() => setCur(i)} onClick={() => go(h.href)} className={`flex w-full items-baseline gap-2 rounded-lg px-2 py-1.5 text-left text-sm ${i === cur ? 'bg-blue-50' : 'hover:bg-slate-50'}`}>
            <span className="shrink-0 font-mono text-xs text-slate-500">{h.code}</span><span className="truncate font-medium text-slate-900">{h.title}</span>{h.sub && <span className="truncate text-xs text-slate-400">· {h.sub}</span>}</button>; })}</div>)}</div>}
  </div>);
}
