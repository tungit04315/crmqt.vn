'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { KIND_NAMES, type SvcKind } from '@/lib/payroll-core';
import type { Share } from '@/lib/commission-core';
import { errMsg } from '@/components/catalog/shared';
import { Alert, inp } from '@/components/ui/form';
import { ghostBtn, panel } from '@/components/ui/kit';
import { Modal } from '@/components/ui/Modal';
import { vnd } from './PayrollHome';

interface Item { id: string; code: string; kind: string | null; value: number; signedDate: string | null; owner: string; customer: string; ownerEmployeeId: string | null; shares: Share[] }
interface Res { items: Item[]; employees: { id: string; name: string }[] }
export default function SplitsView() {
  const [r, setR] = useState<Res | null>(null), [err, setErr] = useState<string | null>(null), [q, setQ] = useState(''), [edit, setEdit] = useState<Item | null>(null);
  const load = () => api<Res>('/api/payroll/splits').then(setR).catch(e => setErr(errMsg(e, 'Không tải được danh sách hợp đồng.')));
  useEffect(() => { load(); }, []);
  const list = useMemo(() => (r?.items ?? []).filter(i => !q || [i.code, i.customer, i.owner].some(s => s.toLowerCase().includes(q.toLowerCase()))), [r, q]);
  const name = (id: string) => r?.employees.find(e => e.id === id)?.name ?? id;
  return (<div className="space-y-4"><Link href="/payroll" className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline"><ArrowLeft size={14} />Bảng lương</Link>
    <div><h1 className="text-2xl font-bold text-slate-900">Chia hoa hồng theo hợp đồng</h1><p className="text-sm text-slate-500">Mặc định 100% cho người phụ trách hợp đồng. Bấm “Chia” để chia cho nhiều người (kể cả cộng tác viên).</p></div>
    {err && <Alert>{err}</Alert>}
    <div className={`${panel} p-4`}><div className="relative mb-3 max-w-sm"><Search size={15} className="absolute left-3 top-2.5 text-slate-400" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Tìm mã hợp đồng, khách hàng, người phụ trách…" className="h-9 w-full rounded-lg bg-slate-100 pl-9 text-sm outline-none focus:ring-2 focus:ring-blue-200" /></div>
      {!r ? <p className="p-6 text-center text-sm text-slate-400">Đang tải…</p> : <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-slate-100 text-left text-xs text-slate-500"><th className="py-2">Hợp đồng</th><th>Khách hàng</th><th>Loại</th><th>Giá trị</th><th>Ngày ký</th><th>Chia hoa hồng</th><th /></tr></thead>
        <tbody>{list.map(i => <tr key={i.id} className="border-b border-slate-50"><td className="py-2.5 font-mono text-xs">{i.code}</td><td>{i.customer}</td><td>{i.kind ? KIND_NAMES[i.kind as SvcKind] ?? i.kind : '—'}</td><td>{vnd(i.value)}</td><td>{i.signedDate?.split('-').reverse().join('/')}</td>
          <td className="text-xs">{i.shares.length ? i.shares.map(s => `${name(s.employeeId)} ${s.percent}%`).join(' · ') : i.ownerEmployeeId ? <span className="text-slate-500">{i.owner} 100% (mặc định)</span> : <span className="text-amber-600">{i.owner || '—'} chưa có hồ sơ nhân sự — chưa tính hoa hồng</span>}</td>
          <td><button className="text-xs text-blue-600 hover:underline" onClick={() => setEdit(i)}>Chia</button></td></tr>)}
          {list.length === 0 && <tr><td colSpan={7} className="p-6 text-center text-slate-400">Không có hợp đồng đã ký.</td></tr>}</tbody></table></div>}</div>
    {edit && r && <Editor item={edit} employees={r.employees} onClose={() => setEdit(null)} onSave={async shares => { await api(`/api/payroll/splits/${edit.id}`, { method: 'PUT', json: { shares } }); setEdit(null); await load(); }} />}</div>);
}
function Editor({ item, employees, onClose, onSave }: { item: Item; employees: { id: string; name: string }[]; onClose: () => void; onSave: (s: Share[]) => Promise<void> }) {
  const [sh, setSh] = useState<Share[]>(item.shares.length ? item.shares : item.ownerEmployeeId ? [{ employeeId: item.ownerEmployeeId, percent: 100 }] : [{ employeeId: '', percent: 100 }]), [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const total = sh.reduce((a, s) => a + (Number(s.percent) || 0), 0);
  return (<Modal title={`Chia hoa hồng · ${item.code}`} onClose={onClose}><div className="space-y-3">{err && <Alert>{err}</Alert>}<p className="text-xs text-slate-500">Giá trị hợp đồng {vnd(item.value)}. Tổng tỷ lệ phải đúng 100%. Để trống danh sách = quay về mặc định (100% người phụ trách).</p>
    {sh.map((s, i) => <div key={i} className="flex gap-2"><select className={inp} value={s.employeeId} onChange={e => setSh(sh.map((x, j) => (j === i ? { ...x, employeeId: e.target.value } : x)))}><option value="">— Chọn nhân sự —</option>{employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select>
      <input type="number" min={0} max={100} step="0.5" className={`${inp} w-24`} value={s.percent} onChange={e => setSh(sh.map((x, j) => (j === i ? { ...x, percent: Number(e.target.value) } : x)))} /><span className="self-center text-xs">%</span>
      <button type="button" onClick={() => setSh(sh.filter((_, j) => j !== i))} className="text-slate-400 hover:text-red-600" aria-label="Xóa"><Trash2 size={15} /></button></div>)}
    <div className="flex items-center justify-between"><button type="button" className={ghostBtn} onClick={() => setSh([...sh, { employeeId: '', percent: 0 }])}><Plus size={14} />Thêm người</button><span className={`text-sm font-semibold ${Math.abs(total - 100) < 0.001 || sh.length === 0 ? 'text-emerald-600' : 'text-red-600'}`}>Tổng: {total}%</span></div>
    <div className="flex justify-end gap-2"><button className={ghostBtn} onClick={onClose}>Hủy</button><button disabled={busy} className="h-9 rounded-lg bg-blue-600 px-5 text-sm font-medium text-white disabled:opacity-60" onClick={async () => { setBusy(true); setErr(null); try { await onSave(sh.filter(s => s.employeeId)); } catch (e) { setErr(errMsg(e, 'Không lưu được.')); setBusy(false); } }}>Lưu</button></div></div></Modal>);
}
