'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { api, download } from '@/lib/api';
import type { Adjustment } from '@/lib/payroll-calc';
import type { LineDto, PeriodDto } from '@/lib/server/payroll';
import { errMsg } from '@/components/catalog/shared';
import { Alert, inp } from '@/components/ui/form';
import { ghostBtn, panel } from '@/components/ui/kit';
import { Modal } from '@/components/ui/Modal';
import { Slip, StatusPill, vnd } from './PayrollHome';

interface Res { period: PeriodDto | null; lines: LineDto[]; canApprove: boolean }
const ACTIONS: Record<string, { a: string; l: string; cls: string; full?: boolean }[]> = {
  calculated: [{ a: 'submit', l: 'Trình duyệt', cls: 'bg-blue-600' }],
  pending_approval: [{ a: 'approve', l: 'Duyệt & khóa kỳ lương', cls: 'bg-emerald-600', full: true }, { a: 'reject', l: 'Trả về chỉnh sửa', cls: 'bg-amber-600', full: true }],
  approved: [{ a: 'pay', l: 'Xác nhận đã chi lương', cls: 'bg-emerald-600' }, { a: 'reject', l: 'Mở khóa chỉnh sửa', cls: 'bg-amber-600', full: true }],
};
export default function PayrollPeriodView({ month }: { month: string }) {
  const [r, setR] = useState<Res | null>(null), [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false), [edit, setEdit] = useState<LineDto | null>(null), [view, setView] = useState<LineDto | null>(null);
  const load = useCallback(() => api<Res>(`/api/payroll/periods/${month}`).then(setR).catch(e => setErr(errMsg(e, 'Không tải được kỳ lương.'))), [month]);
  useEffect(() => { load(); }, [load]);
  async function run(fn: () => Promise<unknown>) { if (busy) return; setBusy(true); setErr(null); try { await fn(); await load(); } catch (e) { setErr(errMsg(e, 'Thao tác không thành công.')); } finally { setBusy(false); } }
  const p = r?.period, editable = p?.status === 'calculated';
  return (<div className="space-y-4"><Link href="/payroll" className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline"><ArrowLeft size={14} />Bảng lương</Link>
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-bold text-slate-900">Kỳ lương {month.split('-').reverse().join('/')} {p && <span className="ml-2 align-middle"><StatusPill s={p.status} /></span>}</h1>{p && <p className="text-sm text-slate-500">{p.count} người · Thực lĩnh {vnd(p.net)} · Ngày trả {p.payDate.split('-').reverse().join('/')}</p>}</div>
      <div className="flex flex-wrap gap-2">{(p?.status === 'approved' || p?.status === 'paid') && <><button className={ghostBtn} disabled={busy} onClick={() => run(() => download(`/api/payroll/periods/${month}/export?kind=payroll`, `bang-luong-${month}.csv`))}>Xuất bảng lương</button><button className={ghostBtn} disabled={busy} onClick={() => run(() => download(`/api/payroll/periods/${month}/export?kind=bank`, `chuyen-khoan-luong-${month}.csv`))}>File chuyển khoản</button></>}
        {editable && <button className={ghostBtn} disabled={busy} onClick={() => run(() => api('/api/payroll/periods', { method: 'POST', json: { month } }))}>Tính lại</button>}
        {p && (ACTIONS[p.status] ?? []).filter(x => !x.full || r?.canApprove).map(x => <button key={x.a} disabled={busy} onClick={() => run(() => api(`/api/payroll/periods/${month}/action`, { method: 'POST', json: { action: x.a } }))} className={`h-9 rounded-lg px-4 text-sm font-medium text-white disabled:opacity-60 ${x.cls}`}>{x.l}</button>)}</div></div>
    {err && <Alert>{err}</Alert>}
    {r && !p && <div className={`${panel} p-8 text-center text-sm text-slate-500`}>Chưa có kỳ lương này. <button className="text-blue-600 hover:underline" onClick={() => run(() => api('/api/payroll/periods', { method: 'POST', json: { month } }))}>Tính ngay</button></div>}
    {p && <div className={`${panel} overflow-x-auto p-4`}><table className="w-full text-sm"><thead><tr className="border-b border-slate-100 text-left text-xs text-slate-500"><th className="py-2">Nhân viên</th><th>Công</th><th>Lương cơ bản</th><th>Phụ cấp</th><th>Thưởng</th><th>Hoa hồng</th><th>Khấu trừ</th><th>Thực lĩnh</th><th /></tr></thead>
      <tbody>{r!.lines.map(l => <tr key={l.id} className="border-b border-slate-50"><td className="py-2.5"><div className="font-medium text-slate-900">{l.name}</div><div className="font-mono text-xs text-slate-400">{l.code}{l.noProfile && <span className="ml-2 font-sans text-amber-600">chưa có hồ sơ lương</span>}</div></td>
        <td>{l.workedDays}/{l.standardDays}</td><td>{vnd(l.baseSalary)}</td><td>{vnd(l.allowanceTotal)}</td><td>{vnd(l.bonusTotal)}</td><td>{vnd(l.commission)}</td><td>{vnd(l.deductionTotal)}</td><td className="font-semibold">{vnd(l.net)}</td>
        <td className="whitespace-nowrap text-xs"><button className="text-blue-600 hover:underline" onClick={() => setView(l)}>Phiếu</button>{editable && <button className="ml-3 text-blue-600 hover:underline" onClick={() => setEdit(l)}>Sửa</button>}<Link href={`/hr/${l.employeeId}/salary`} className="ml-3 text-slate-500 hover:underline">Lương cứng</Link></td></tr>)}
        {r!.lines.length === 0 && <tr><td colSpan={9} className="p-6 text-center text-slate-400">Không có nhân sự nào trong kỳ.</td></tr>}</tbody></table>
      {p.history.length > 0 && <p className="mt-3 text-xs text-slate-400">Lịch sử: {p.history.slice(-4).map(h => `${h.action} (${h.by}, ${new Date(h.at).toLocaleString('vi-VN')})`).join(' → ')}</p>}</div>}
    {view && <Modal title={`Phiếu lương · ${view.name}`} onClose={() => setView(null)}><Slip l={view} /></Modal>}
    {edit && <EditLine l={edit} onClose={() => setEdit(null)} onSave={async j => { await api(`/api/payroll/lines/${edit.id}`, { method: 'PATCH', json: j }); setEdit(null); await load(); }} />}</div>);
}
function EditLine({ l, onClose, onSave }: { l: LineDto; onClose: () => void; onSave: (j: unknown) => Promise<void> }) {
  const [adj, setAdj] = useState<Adjustment[]>(l.adjustments), [ov, setOv] = useState(l.workedOverride == null ? '' : String(l.workedOverride)), [note, setNote] = useState(l.note), [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  return (<Modal title={`Điều chỉnh · ${l.name}`} onClose={onClose}><div className="space-y-4">{err && <Alert>{err}</Alert>}
    <label className="block text-xs font-semibold text-slate-700">Ngày công thủ công (để trống = lấy từ chấm công)<input type="number" min={0} max={31} step="0.5" className={`${inp} mt-1`} value={ov} onChange={e => setOv(e.target.value)} placeholder={`Chấm công: ${l.workedOverride == null ? l.workedDays : '…'}`} /></label>
    <div><div className="mb-1 text-xs font-semibold text-slate-700">Thưởng / khấu trừ trong kỳ</div>
      {adj.map((a, i) => <div key={i} className="mb-2 flex gap-2"><select className={`${inp} w-32`} value={a.type} onChange={e => setAdj(adj.map((x, j) => (j === i ? { ...x, type: e.target.value as Adjustment['type'] } : x)))}><option value="bonus">Thưởng (+)</option><option value="deduction">Khấu trừ (−)</option></select>
        <input className={inp} placeholder="Nội dung" maxLength={60} value={a.name} onChange={e => setAdj(adj.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} /><input type="number" min={0} className={`${inp} w-36`} value={a.amount} onChange={e => setAdj(adj.map((x, j) => (j === i ? { ...x, amount: Number(e.target.value) } : x)))} />
        <button type="button" onClick={() => setAdj(adj.filter((_, j) => j !== i))} className="text-slate-400 hover:text-red-600" aria-label="Xóa"><Trash2 size={15} /></button></div>)}
      <button type="button" className={ghostBtn} onClick={() => setAdj([...adj, { type: 'bonus', name: '', amount: 0 }])}><Plus size={14} />Thêm khoản</button></div>
    <label className="block text-xs font-semibold text-slate-700">Ghi chú<input className={`${inp} mt-1`} maxLength={200} value={note} onChange={e => setNote(e.target.value)} /></label>
    <div className="flex justify-end gap-2"><button className={ghostBtn} onClick={onClose}>Hủy</button><button disabled={busy} className="h-9 rounded-lg bg-blue-600 px-5 text-sm font-medium text-white disabled:opacity-60" onClick={async () => { setBusy(true); setErr(null); try { await onSave({ adjustments: adj, workedOverride: ov === '' ? null : Number(ov), note }); } catch (e) { setErr(errMsg(e, 'Không lưu được.')); setBusy(false); } }}>Lưu</button></div></div></Modal>);
}
