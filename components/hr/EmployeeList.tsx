'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Plus, Search, UsersRound } from 'lucide-react';
import { api } from '@/lib/api';
import { KIND_LABEL, WORK_STATUS_LABEL } from '@/lib/hr-core';
import type { EmployeeDto } from '@/lib/server/hr';
import { errMsg } from '@/components/catalog/shared';
import { ErrorBanner, ghostBtn, panel, selectCls } from '@/components/ui/kit';

export type EmployeeList = { items: EmployeeDto[]; canCreate: boolean; scope: string };
export const STATUS_TONE: Record<string, string> = { working: 'bg-emerald-50 text-emerald-700', probation: 'bg-amber-50 text-amber-700', leave: 'bg-slate-100 text-slate-600', resigned: 'bg-red-50 text-red-600' };

export default function EmployeeListView() {
  const [data, setData] = useState<EmployeeList | null>(null), [err, setErr] = useState<string | null>(null), [q, setQ] = useState(''), [status, setStatus] = useState(''), [kind, setKind] = useState(''), [busy, setBusy] = useState(false);
  const load = () => api<EmployeeList>('/api/hr/employees').then(setData).catch(e => setErr(errMsg(e, 'Không tải được danh sách nhân sự.')));
  useEffect(() => { load(); }, []);
  const list = useMemo(() => (data?.items ?? []).filter(e => (!status || e.workStatus === status) && (!kind || e.kind === kind) && (!q || [e.fullName, e.code, e.title ?? '', e.departmentName, e.phone ?? ''].some(s => s.toLowerCase().includes(q.toLowerCase())))), [data, q, status, kind]);
  async function importUsers() {
    if (busy) return; setBusy(true); setErr(null);
    try { await api('/api/hr/employees/import', { method: 'POST', json: {} }); await load(); } catch (e) { setErr(errMsg(e, 'Không khởi tạo được hồ sơ.')); } finally { setBusy(false); }
  }
  return (<div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-bold text-slate-900">Nhân sự</h1><p className="text-sm text-slate-500">Hồ sơ nhân viên, cộng tác viên và thông tin ngân hàng nhận lương.</p></div>
      {data?.canCreate && <div className="flex gap-2"><button onClick={importUsers} disabled={busy} className={ghostBtn}><UsersRound size={15} />{busy ? 'Đang tạo…' : 'Tạo hồ sơ từ tài khoản CRM'}</button>
        <Link href="/hr/new" className="flex h-9 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white"><Plus size={16} />Thêm hồ sơ</Link></div>}</div>
    {err && <ErrorBanner>{err}</ErrorBanner>}
    <div className={`${panel} p-4`}>
      <div className="mb-3 flex flex-wrap gap-2"><div className="relative min-w-[220px] flex-1"><Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Tìm theo mã, họ tên, chức danh, phòng ban…" className="h-9 w-full rounded-lg bg-slate-100 pl-9 text-sm outline-none focus:ring-2 focus:ring-blue-200" /></div>
        <select className={selectCls} value={status} onChange={e => setStatus(e.target.value)}><option value="">Mọi trạng thái</option>{Object.entries(WORK_STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <select className={selectCls} value={kind} onChange={e => setKind(e.target.value)}><option value="">Nhân viên & CTV</option>{Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
      {!data ? <p className="p-6 text-center text-sm text-slate-400">Đang tải…</p> : list.length === 0 ? <p className="p-8 text-center text-sm text-slate-500">{data.items.length === 0 ? 'Chưa có hồ sơ nhân sự nào.' : 'Không có hồ sơ khớp bộ lọc.'}</p> :
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-slate-100 text-left text-xs text-slate-500"><th className="py-2 pr-3">Mã</th><th className="pr-3">Họ tên</th><th className="pr-3">Phòng ban</th><th className="pr-3">Chức danh</th><th className="pr-3">Loại</th><th className="pr-3">Ngày vào</th><th>Trạng thái</th></tr></thead>
          <tbody>{list.map(e => <tr key={e.id} className="border-b border-slate-50 hover:bg-slate-50/70"><td className="py-2.5 pr-3 font-mono text-xs text-slate-500">{e.code}</td>
            <td className="pr-3"><Link href={`/hr/${e.id}`} className="font-medium text-blue-700 hover:underline">{e.fullName}</Link>{e.uid ? '' : <span className="ml-2 text-[11px] text-slate-400">không có tài khoản</span>}</td>
            <td className="pr-3 text-slate-600">{e.departmentName || '—'}</td><td className="pr-3 text-slate-600">{e.title ?? '—'}</td><td className="pr-3 text-slate-600">{KIND_LABEL[e.kind as keyof typeof KIND_LABEL] ?? e.kind}</td><td className="pr-3 text-slate-600">{e.startDate ?? '—'}</td>
            <td><span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_TONE[e.workStatus] ?? ''}`}>{WORK_STATUS_LABEL[e.workStatus as keyof typeof WORK_STATUS_LABEL] ?? e.workStatus}</span></td></tr>)}</tbody></table></div>}
    </div></div>);
}
