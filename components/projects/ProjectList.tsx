'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Plus, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/opportunity-core';
import { P_STATUS_LABEL, PROJECT_STATUSES, type PStatus } from '@/lib/project-core';
import type { ProjectListData } from '@/types/project';
import { Empty, errMsg, ProgressBar, PStatusBadge } from './ui';

const PAGE = 10;
export default function ProjectList() {
  const [data, setData] = useState<ProjectListData | null>(null), [err, setErr] = useState<string | null>(null), [q, setQ] = useState(''), [status, setStatus] = useState<PStatus | ''>(''), [late, setLate] = useState(false), [page, setPage] = useState(0);
  useEffect(() => { api<ProjectListData>('/api/projects').then(setData).catch(e => setErr(errMsg(e, 'Không tải được danh sách dự án.'))); }, []);
  const all = data?.items ?? [];
  const list = useMemo(() => all.filter(p => (!status || p.status === status) && (!late || p.overdue) && (!q || [p.name, p.code, p.customerName, p.contractCode, p.managerName].some(s => s.toLowerCase().includes(q.toLowerCase())))), [all, status, late, q]);
  const cnt = (s: PStatus) => data?.counts[s] ?? 0, overdue = all.filter(p => p.overdue).length;
  const cards: [string, number, string, () => void][] = [['Tất cả dự án', all.length, 'text-slate-900', () => { setStatus(''); setLate(false); setPage(0); }], ['Đang thực hiện', cnt('in_progress'), 'text-blue-600', () => { setStatus('in_progress'); setLate(false); setPage(0); }],
    ['Quá hạn', overdue, 'text-red-600', () => { setStatus(''); setLate(true); setPage(0); }], ['Chờ nghiệm thu', cnt('pending_acceptance'), 'text-violet-600', () => { setStatus('pending_acceptance'); setLate(false); setPage(0); }], ['Hoàn thành', cnt('completed'), 'text-emerald-600', () => { setStatus('completed'); setLate(false); setPage(0); }]];
  const sc = 'h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs';
  return (<div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-bold text-slate-900">Dự án triển khai</h1><p className="text-sm text-slate-500">Theo dõi tiến độ triển khai của các hợp đồng đã ký.</p></div>
      {data?.can.create && <Link href="/projects/new" className="flex h-9 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white"><Plus size={16} />Lập dự án</Link>}</div>
    {err && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-600">{err}</div>}
    <div className="grid grid-cols-2 gap-3 md:grid-cols-5">{cards.map(([l, v, c, fn]) => <button key={l} onClick={fn} className="rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-blue-200"><div className="text-xs text-slate-500">{l}</div><b className={`text-2xl ${c}`}>{v}</b></button>)}</div>
    {data?.truncated && <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-700">Chỉ hiển thị 500 dự án mới nhất trong phạm vi của bạn.</p>}
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="mb-3 flex flex-wrap gap-2"><div className="relative min-w-[220px] flex-1"><Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
      <input value={q} onChange={e => { setQ(e.target.value); setPage(0); }} placeholder="Tìm theo mã, tên dự án, khách hàng, hợp đồng, người quản lý…" className="h-9 w-full rounded-lg bg-slate-100 pl-9 text-sm outline-none" /></div>
      <select className={sc} value={status} onChange={e => { setStatus(e.target.value as PStatus | ''); setPage(0); }}><option value="">Tất cả trạng thái</option>{PROJECT_STATUSES.map(k => <option key={k} value={k}>{P_STATUS_LABEL[k]}</option>)}</select>
      <label className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs"><input type="checkbox" checked={late} onChange={e => { setLate(e.target.checked); setPage(0); }} />Chỉ dự án quá hạn</label></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[960px] text-xs"><thead className="bg-slate-50 text-left text-slate-500"><tr>{['Mã', 'Dự án', 'Khách hàng', 'Quản lý', 'Tiến độ', 'Hạn dự kiến', 'Trạng thái'].map(h => <th key={h} className="p-2 font-medium">{h}</th>)}</tr></thead>
        <tbody>{list.slice(page * PAGE, page * PAGE + PAGE).map(p => (<tr key={p.id} className="border-b last:border-0 hover:bg-slate-50"><td className="p-2 font-medium">{p.code}</td>
          <td className="max-w-[260px] p-2"><Link href={`/projects/${p.id}`} className="block truncate font-semibold text-blue-700 hover:underline">{p.name}</Link><span className="text-[11px] text-slate-400">HĐ {p.contractCode}</span></td>
          <td className="max-w-[180px] truncate p-2">{p.customerName}</td><td className="p-2">{p.managerName}</td>
          <td className="w-44 p-2"><ProgressBar pct={p.stats.progress} slim /><div className="mt-0.5 text-[10px] text-slate-400">{p.stats.done}/{p.stats.total} công việc{p.stats.overdue > 0 && <span className="text-red-500"> · {p.stats.overdue} trễ</span>}</div></td>
          <td className="whitespace-nowrap p-2">{formatDate(p.endDate)}{p.overdue && <span className="ml-1 text-red-600">(trễ {p.overdueDays} ngày)</span>}</td><td className="p-2"><PStatusBadge s={p.status} /></td></tr>))}</tbody></table>
        {!data && !err && <Empty>Đang tải…</Empty>}{data && !list.length && <Empty>{all.length ? 'Không có dự án phù hợp bộ lọc.' : 'Chưa có dự án nào. Lập dự án từ một hợp đồng đã ký.'}</Empty>}</div>
      <div className="mt-3 flex items-center justify-between text-xs text-slate-500"><span>{list.length} dự án</span><span className="flex gap-2">
        <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="rounded border px-3 py-1 disabled:opacity-40">Trước</button>
        <button disabled={(page + 1) * PAGE >= list.length} onClick={() => setPage(p => p + 1)} className="rounded border px-3 py-1 disabled:opacity-40">Sau</button></span></div></div></div>);
}
