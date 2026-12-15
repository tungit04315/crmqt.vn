'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { PERIOD_LABEL, type PeriodStatus } from '@/lib/payroll-calc';
import type { LineDto, PeriodDto } from '@/lib/server/payroll';
import { useAuth } from '@/contexts/AuthContext';
import { errMsg } from '@/components/catalog/shared';
import { Alert, inp } from '@/components/ui/form';
import { panel } from '@/components/ui/kit';

export const vnd = (n: number) => `${n.toLocaleString('vi-VN')} đ`;
const TONE: Record<string, string> = { calculated: 'bg-slate-100 text-slate-600', pending_approval: 'bg-amber-50 text-amber-700', approved: 'bg-blue-50 text-blue-700', paid: 'bg-emerald-50 text-emerald-700' };
export const StatusPill = ({ s }: { s: string }) => <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${TONE[s] ?? ''}`}>{PERIOD_LABEL[s as PeriodStatus] ?? s}</span>;

function Payslips() {
  const [items, setItems] = useState<(LineDto & { month: string; status: string; payDate: string })[] | null>(null);
  useEffect(() => { api<{ items: typeof items }>('/api/payroll/mine').then(r => setItems(r.items)).catch(() => setItems([])); }, []);
  if (!items) return <p className="p-6 text-sm text-slate-400">Đang tải…</p>;
  return (<div className="mx-auto max-w-3xl space-y-4"><div><h1 className="text-2xl font-bold text-slate-900">Phiếu lương của tôi</h1><p className="text-sm text-slate-500">Hiển thị sau khi kỳ lương được duyệt.</p></div>
    {items.length === 0 && <p className={`${panel} p-8 text-center text-sm text-slate-500`}>Chưa có phiếu lương nào.</p>}
    {items.map(l => <section key={l.id} className={`${panel} p-5`}><div className="mb-3 flex items-center justify-between"><h2 className="font-semibold text-slate-900">Kỳ lương {l.month.split('-').reverse().join('/')}</h2><StatusPill s={l.status} /></div><Slip l={l} />
      <p className="mt-2 text-xs text-slate-400">Ngày trả lương dự kiến: {l.payDate.split('-').reverse().join('/')}</p></section>)}</div>);
}
export function Slip({ l }: { l: LineDto }) {
  const R = ({ t, v, b, neg }: { t: string; v: number; b?: boolean; neg?: boolean }) => <div className={`flex justify-between py-1 text-sm ${b ? 'border-t border-slate-200 pt-2 font-semibold text-slate-900' : 'text-slate-600'}`}><span>{t}</span><span>{neg ? '−' : ''}{vnd(v)}</span></div>;
  return (<div><R t={`Lương cơ bản (${l.workedDays}/${l.standardDays} công)`} v={l.baseSalary} />{l.allowances.map((a, i) => <R key={i} t={`Phụ cấp: ${a.name}`} v={a.amount} />)}{l.adjustments.filter(a => a.type === 'bonus').map((a, i) => <R key={i} t={`Thưởng: ${a.name}`} v={a.amount} />)}{l.commission > 0 && <R t="Hoa hồng" v={l.commission} />}{l.commissionDetail?.detail.map((d, i) => <div key={i} className="flex justify-between pl-4 text-xs text-slate-400"><span>{d.code} · {d.part === 'sign' ? 'khi ký' : 'khi thu đủ'}</span><span>DT {vnd(d.revenue)}</span></div>)}
    {l.deductionsRecurring.map((a, i) => <R key={i} t={a.name} v={a.amount} neg />)}{l.adjustments.filter(a => a.type === 'deduction').map((a, i) => <R key={i} t={`Khấu trừ: ${a.name}`} v={a.amount} neg />)}<R t="Thực lĩnh" v={l.net} b /></div>);
}
export default function PayrollHome() {
  const { profile } = useAuth(), priv = ['super_admin', 'director', 'accountant'].includes(profile?.role ?? '');
  const [items, setItems] = useState<PeriodDto[] | null>(null), [err, setErr] = useState<string | null>(null), [month, setMonth] = useState(new Date().toISOString().slice(0, 7)), [busy, setBusy] = useState(false);
  useEffect(() => { if (priv) api<{ items: PeriodDto[] }>('/api/payroll/periods').then(r => setItems(r.items)).catch(e => setErr(errMsg(e, 'Không tải được danh sách kỳ lương.'))); }, [priv]);
  if (!profile) return null; if (!priv) return <Payslips />;
  async function create() { if (busy) return; setBusy(true); setErr(null); try { await api('/api/payroll/periods', { method: 'POST', json: { month } }); window.location.href = `/payroll/${month}`; } catch (e) { setErr(errMsg(e, 'Không tính được kỳ lương.')); setBusy(false); } }
  return (<div className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-bold text-slate-900">Bảng lương</h1><p className="text-sm text-slate-500">Tính lương theo kỳ tháng: Kế toán tính và trình, Giám đốc duyệt.</p></div>
    <div className="flex flex-wrap items-center gap-2"><Link href="/payroll/splits" className="flex h-10 items-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">Chia hoa hồng</Link><input type="month" className={`${inp} w-44`} value={month} onChange={e => setMonth(e.target.value)} /><button onClick={create} disabled={busy} className="flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white disabled:opacity-60"><Plus size={16} />Tính / mở kỳ lương</button></div></div>
    {err && <Alert>{err}</Alert>}
    <div className={`${panel} overflow-x-auto p-4`}>{!items ? <p className="p-6 text-center text-sm text-slate-400">Đang tải…</p> : items.length === 0 ? <p className="p-8 text-center text-sm text-slate-500">Chưa có kỳ lương nào. Chọn tháng rồi bấm “Tính / mở kỳ lương”.</p> :
      <table className="w-full text-sm"><thead><tr className="border-b border-slate-100 text-left text-xs text-slate-500"><th className="py-2">Kỳ</th><th>Số người</th><th>Tổng thu nhập</th><th>Khấu trừ</th><th>Thực lĩnh</th><th>Ngày trả</th><th>Trạng thái</th></tr></thead>
        <tbody>{items.map(p => <tr key={p.id} className="border-b border-slate-50 hover:bg-slate-50"><td className="py-2.5"><Link href={`/payroll/${p.month}`} className="font-medium text-blue-700 hover:underline">{p.month.split('-').reverse().join('/')}</Link></td><td>{p.count}</td><td>{vnd(p.gross)}</td><td>{vnd(p.deduction)}</td><td className="font-semibold">{vnd(p.net)}</td><td>{p.payDate.split('-').reverse().join('/')}</td><td><StatusPill s={p.status} /></td></tr>)}</tbody></table>}</div></div>);
}
