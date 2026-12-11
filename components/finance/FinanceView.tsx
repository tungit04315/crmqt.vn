'use client';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { AlertTriangle, BarChart3, CheckCircle2, Hourglass, Plus, Search, Trash2, Wallet } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { Modal } from '@/components/ui/Modal';
import { ErrorBanner, PageHeader, Pills, Skeleton, StatCard, ghostBtn, panel, selectCls } from '@/components/ui/kit';
import { notify, promptDialog } from '@/components/ui/notify';
import { Alert, FormFooter, L, area, fmtNum, inp, newRequestId } from '@/components/ui/form';
import { METHOD_LABEL, R_STATUS_LABEL } from '@/lib/receivable-core';
import type { PaymentDto, PayMethod, PendingPlanDto, PlanItem, ReceivableDto, ReceivableHistoryDto, ReceivableSummary, RStatus } from '@/types/receivable';

interface ListData { items: ReceivableDto[]; summary: ReceivableSummary; truncated: boolean; can: { write: boolean } }
interface Detail { receivable: ReceivableDto; payments: PaymentDto[]; history: ReceivableHistoryDto[] }
interface Suggest { contractId: string; code: string; title: string; customerName: string; value: number; signedDate: string | null; hasPlan: boolean; items: PlanItem[] }
const vnd = (n: number) => `${n.toLocaleString('vi-VN')} ₫`;
const dmy = (s: string | null) => (s ? s.split('-').reverse().join('/') : '—');
const msg = (e: unknown, d: string) => (e instanceof ApiError ? e.message : d);
const today = () => new Date().toLocaleDateString('sv', { timeZone: 'Asia/Ho_Chi_Minh' });
const BADGE: Record<RStatus, string> = { unpaid: 'bg-slate-100 text-slate-700', partial: 'bg-amber-100 text-amber-800', paid: 'bg-emerald-100 text-emerald-800', overdue: 'bg-red-100 text-red-700' };
const Badge = ({ s }: { s: RStatus }) => <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${BADGE[s]}`}><span className={`h-1.5 w-1.5 rounded-full ${BADGE_DOT[s]}`} />{R_STATUS_LABEL[s]}</span>;

const AGE_COLOR: Record<string, string> = { current: 'bg-emerald-500', d1_30: 'bg-amber-400', d31_60: 'bg-orange-500', d61_90: 'bg-red-500', d90p: 'bg-red-800' };
const BADGE_DOT: Record<RStatus, string> = { unpaid: 'bg-slate-400', partial: 'bg-amber-500', paid: 'bg-emerald-500', overdue: 'bg-red-500' };

export default function FinanceView() {
  const [data, setData] = useState<ListData | null>(null), [pending, setPending] = useState<PendingPlanDto[]>([]), [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<'debt' | 'plan'>('debt'), [status, setStatus] = useState<'all' | RStatus>('all'), [q, setQ] = useState('');
  const [openId, setOpenId] = useState<string | null>(null), [planFor, setPlanFor] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { const d = await api<ListData>('/api/finance/receivables'); setData(d); setErr(null); if (d.can.write) setPending((await api<{ items: PendingPlanDto[] }>('/api/finance/pending-plans')).items); else setPending([]); }
    catch (e) { setErr(msg(e, 'Không tải được công nợ.')); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const rows = useMemo(() => (data?.items ?? []).filter(r => (status === 'all' || r.status === status) && (!q || `${r.contractCode} ${r.customerName} ${r.label}`.toLowerCase().includes(q.toLowerCase()))), [data, status, q]);
  const s = data?.summary, canW = !!data?.can.write, total = s ? Math.max(1, s.aging.reduce((a, x) => a + x.amount, 0)) : 1;
  const counts = useMemo(() => { const m: Record<string, number> = { all: data?.items.length ?? 0 }; for (const r of data?.items ?? []) m[r.status] = (m[r.status] ?? 0) + 1; return m; }, [data]);
  const soonLimit = new Date(Date.now() + 7 * 864e5).toLocaleDateString('sv', { timeZone: 'Asia/Ho_Chi_Minh' });
  const soon = (data?.items ?? []).filter(r => r.remaining > 0 && r.overdueDays === 0 && r.dueDate && r.dueDate >= today() && r.dueDate <= soonLimit), late = (data?.items ?? []).filter(r => r.status === 'overdue');
  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader icon={<Wallet size={22} />} title="Thu tiền & Công nợ" subtitle="Kế hoạch thu theo từng đợt của hợp đồng đã ký, ghi nhận tiền đã thu và theo dõi nợ quá hạn."
        actions={<Link href="/reports/receivables" className={ghostBtn}><BarChart3 size={14} />Xem báo cáo công nợ</Link>} />
      {err && <div className="mb-4"><ErrorBanner>{err}</ErrorBanner></div>}
      {!data && !err && <div className="space-y-4" role="status" aria-label="Đang tải"><div className="grid grid-cols-2 gap-4 xl:grid-cols-4">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-[112px]" />)}</div><Skeleton className="h-24" /><Skeleton className="h-72" /></div>}
      {data && s && <div className="space-y-5">
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          <StatCard label="Tổng kế hoạch thu" value={vnd(s.planned)} sub={`${s.count} khoản`} tone="blue" icon={<Wallet size={16} />} />
          <StatCard label="Đã thu" value={vnd(s.paid)} sub={s.planned > 0 ? `${Math.round((s.paid / s.planned) * 100)}% kế hoạch` : undefined} tone="green" icon={<CheckCircle2 size={16} />} />
          <StatCard label="Còn phải thu" value={vnd(s.outstanding)} tone="amber" icon={<Hourglass size={16} />} />
          <StatCard label="Nợ quá hạn" value={vnd(s.overdue)} sub={`${s.overdueCount} khoản`} tone={s.overdue > 0 ? 'red' : 'slate'} icon={<AlertTriangle size={16} />} onClick={s.overdue > 0 ? () => { setTab('debt'); setStatus('overdue'); } : undefined} active={status === 'overdue'} />
        </div>
        <section className={`${panel} p-5`} aria-label="Tuổi nợ">
          <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold text-slate-900">Tuổi nợ — phần còn phải thu</h2><span className="text-xs text-slate-500">{vnd(s.outstanding)}</span></div>
          <div className="flex h-3 overflow-hidden rounded-full bg-slate-100" role="img" aria-label="Phân bổ tuổi nợ">{s.aging.map(a => a.amount > 0 && <div key={a.key} className={AGE_COLOR[a.key]} style={{ width: `${(a.amount / total) * 100}%` }} title={`${a.label}: ${vnd(a.amount)}`} />)}</div>
          <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-5">{s.aging.map(a => <div key={a.key} className="flex items-start gap-2"><span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${AGE_COLOR[a.key]}`} /><div><div className="text-xs text-slate-500">{a.label}</div><div className="text-sm font-semibold tabular-nums text-slate-900">{vnd(a.amount)}</div><div className="text-[11px] text-slate-400">{a.count} khoản</div></div></div>)}</div>
        </section>
        {(late.length > 0 || soon.length > 0) && <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5" aria-label="Cần chú ý">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-900"><AlertTriangle size={15} />Cần chú ý</div>
          <ul className="grid gap-1.5 md:grid-cols-2">
            {late.slice(0, 4).map(r => <li key={r.id}><button onClick={() => setOpenId(r.id)} className="w-full rounded-lg bg-white/70 px-3 py-2 text-left text-sm text-red-700 transition hover:bg-white">Quá hạn {r.overdueDays} ngày · <b>{r.contractCode}</b> · {r.customerName} · {vnd(r.remaining)}</button></li>)}
            {soon.slice(0, 4).map(r => <li key={r.id}><button onClick={() => setOpenId(r.id)} className="w-full rounded-lg bg-white/70 px-3 py-2 text-left text-sm text-amber-800 transition hover:bg-white">Đến hạn {dmy(r.dueDate)} · <b>{r.contractCode}</b> · {r.customerName} · {vnd(r.remaining)}</button></li>)}</ul>
          {late.length + soon.length > 8 && <p className="mt-2 text-xs text-slate-500">Còn nhiều khoản khác — dùng bộ lọc trạng thái ở bảng bên dưới.</p>}</section>}
        {data.truncated && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">Chỉ hiển thị 2.000 khoản mới nhất; số liệu tổng hợp có thể chưa đủ.</p>}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Pills label="Chế độ xem" value={tab} onChange={setTab} options={[{ value: 'debt', label: 'Công nợ phải thu' }, ...(canW ? [{ value: 'plan' as const, label: `Chờ lập kế hoạch thu${pending.length ? ` (${pending.length})` : ''}` }] : [])]} />
          {tab === 'debt' && <div className="flex flex-wrap items-center gap-2">
            <div className="relative"><Search size={14} className="absolute left-3 top-3 text-slate-400" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Tìm hợp đồng, khách hàng…" className={`${selectCls} h-10 w-60 pl-9`} aria-label="Tìm kiếm" /></div></div>}
        </div>
        {tab === 'debt' && <>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lọc theo trạng thái">
            {([['all', 'Tất cả'], ...(Object.keys(R_STATUS_LABEL) as RStatus[]).map(k => [k, R_STATUS_LABEL[k]])] as [string, string][]).map(([k, label]) => <button key={k} onClick={() => setStatus(k as 'all' | RStatus)} aria-pressed={status === k}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] font-medium transition ${status === k ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300'}`}>{k !== 'all' && <span className={`h-2 w-2 rounded-full ${BADGE_DOT[k as RStatus]}`} />}{label}<span className={`text-xs ${status === k ? 'text-blue-100' : 'text-slate-400'}`}>{counts[k] ?? 0}</span></button>)}</div>
          <div className={`${panel} overflow-hidden`}><div className="max-h-[620px] overflow-auto"><table className="w-full min-w-[860px] text-sm">
            <thead className="sticky top-0 z-10 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3 font-semibold">Hợp đồng</th><th className="px-4 py-3 font-semibold">Khách hàng</th><th className="px-4 py-3 font-semibold">Đợt</th><th className="px-4 py-3 text-right font-semibold">Phải thu</th><th className="px-4 py-3 text-right font-semibold">Đã thu</th><th className="px-4 py-3 text-right font-semibold">Còn lại</th><th className="px-4 py-3 font-semibold">Hạn</th><th className="px-4 py-3 font-semibold">Trạng thái</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{rows.map(r => (
              <tr key={r.id} onClick={() => setOpenId(r.id)} className="cursor-pointer transition hover:bg-blue-50/40">
                <td className="px-4 py-3 font-medium text-blue-700">{r.contractCode}</td><td className="px-4 py-3">{r.customerName}</td><td className="px-4 py-3 text-slate-600">{r.label}</td>
                <td className="px-4 py-3 text-right tabular-nums">{vnd(r.amount)}</td><td className="px-4 py-3 text-right tabular-nums text-emerald-700">{vnd(r.paidAmount)}</td><td className="px-4 py-3 text-right font-semibold tabular-nums">{vnd(r.remaining)}</td>
                <td className="whitespace-nowrap px-4 py-3">{dmy(r.dueDate)}{r.overdueDays > 0 && <span className="ml-1 text-xs font-medium text-red-600">+{r.overdueDays} ngày</span>}</td><td className="px-4 py-3"><Badge s={r.status} /></td></tr>))}
              {rows.length === 0 && <tr><td colSpan={8} className="px-4 py-12 text-center text-slate-500">{(data.items.length === 0) ? `Chưa có khoản thu nào${canW ? ' — hãy lập kế hoạch thu cho hợp đồng đã ký ở thẻ “Chờ lập kế hoạch thu”.' : '.'}` : 'Không có khoản nào khớp bộ lọc.'}</td></tr>}</tbody></table></div></div>
        </>}
        {tab === 'plan' && canW && <div className={`${panel} overflow-hidden`}><div className="overflow-auto"><table className="w-full min-w-[720px] text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3 font-semibold">Hợp đồng</th><th className="px-4 py-3 font-semibold">Khách hàng</th><th className="px-4 py-3 font-semibold">Ngày ký</th><th className="px-4 py-3 text-right font-semibold">Giá trị</th><th className="px-4 py-3" /></tr></thead>
          <tbody className="divide-y divide-slate-100">{pending.map(p => <tr key={p.contractId} className="hover:bg-blue-50/40"><td className="px-4 py-3"><Link href={`/contracts/${p.contractId}`} className="font-medium text-blue-700 hover:underline">{p.code}</Link><div className="text-xs text-slate-500">{p.title}</div></td><td className="px-4 py-3">{p.customerName}</td><td className="px-4 py-3">{dmy(p.signedDate)}</td><td className="px-4 py-3 text-right tabular-nums">{vnd(p.value)}</td>
            <td className="px-4 py-3 text-right"><button onClick={() => setPlanFor(p.contractId)} className="h-8 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white shadow-sm hover:bg-blue-700">Lập kế hoạch thu</button></td></tr>)}
            {pending.length === 0 && <tr><td colSpan={5} className="px-4 py-12 text-center text-slate-500">Mọi hợp đồng đã ký đều có kế hoạch thu.</td></tr>}</tbody></table></div></div>}
      </div>}
      {openId && <DetailModal id={openId} canW={canW} onClose={() => setOpenId(null)} onChanged={load} />}
      {planFor && <PlanModal contractId={planFor} onClose={() => setPlanFor(null)} onDone={() => { setPlanFor(null); setTab('debt'); void load(); }} />}
    </div>
  );
}

function DetailModal({ id, canW, onClose, onChanged }: { id: string; canW: boolean; onClose: () => void; onChanged: () => Promise<void> }) {
  const [remind, setRemind] = useState(false), [d, setD] = useState<Detail | null>(null), [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false), [rid, setRid] = useState(newRequestId);
  const [amount, setAmount] = useState(''), [date, setDate] = useState(today), [method, setMethod] = useState<PayMethod>('transfer'), [ref, setRef] = useState(''), [note, setNote] = useState('');
  const reload = useCallback(async () => { try { setD(await api<Detail>(`/api/finance/receivables/${id}`)); } catch (e) { setErr(msg(e, 'Không tải được khoản thu.')); } }, [id]);
  useEffect(() => { void reload(); }, [reload]);
  const r = d?.receivable;
  async function pay(e: FormEvent) {
    e.preventDefault(); if (!r) return; setBusy(true); setErr(null);
    try { await api(`/api/finance/receivables/${id}/payments`, { method: 'POST', json: { requestId: rid, amount: Number(amount), paidDate: date, method, reference: ref, note } }); notify.success('Đã ghi nhận khoản thu.'); setAmount(''); setRef(''); setNote(''); setRid(newRequestId()); await reload(); await onChanged(); }
    catch (x) { setErr(msg(x, 'Không ghi nhận được.')); } finally { setBusy(false); }
  }
  async function voidIt(p: PaymentDto) {
    const reason = await promptDialog({ title: 'Hủy khoản thu', message: `Hủy khoản thu ${vnd(p.amount)} ngày ${dmy(p.paidDate)}? Bản ghi vẫn được lưu để đối soát.`, placeholder: 'Lý do hủy (bắt buộc)', required: true, confirmText: 'Hủy khoản thu' });
    if (!reason) return;
    try { await api(`/api/finance/payments/${p.id}/void`, { method: 'POST', json: { reason } }); notify.success('Đã hủy khoản thu.'); await reload(); await onChanged(); } catch (x) { notify.error(msg(x, 'Không hủy được.')); }
  }
  async function changeDue() {
    if (!r) return; const v = await promptDialog({ title: 'Đổi hạn thu', message: 'Nhập ngày đến hạn mới (YYYY-MM-DD).', initial: r.dueDate ?? '', required: true });
    if (!v) return;
    try { await api(`/api/finance/receivables/${id}/due-date`, { method: 'POST', json: { dueDate: v.trim(), version: r.version } }); notify.success('Đã đổi hạn thu.'); await reload(); await onChanged(); } catch (x) { notify.error(msg(x, 'Không đổi được hạn.')); }
  }
  return (
    <>
    <Modal title={r ? `${r.contractCode} — ${r.label}` : 'Khoản thu'} onClose={onClose} wide hideScroll={remind}>
      {!d && !err && <p className="p-6 text-center text-sm text-slate-500">Đang tải…</p>}
      {err && <Alert>{err}</Alert>}
      {r && d && <div className="space-y-3">
        <div className="grid grid-cols-3 gap-2">
          {([['Phải thu', vnd(r.amount), 'bg-slate-50 text-slate-800'], ['Đã thu', vnd(r.paidAmount), 'bg-emerald-50 text-emerald-700'], ['Còn lại', vnd(r.remaining), r.remaining > 0 ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700']] as const).map(([k, v, c]) => <div key={k} className={`rounded-xl px-3 py-2 ${c}`}><div className="text-[11px] font-medium opacity-70">{k}</div><div className="text-sm font-bold">{v}</div></div>)}</div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl border border-slate-100 px-3 py-2.5 text-xs md:grid-cols-4">
          <div><dt className="text-slate-500">Khách hàng</dt><dd className="font-medium text-slate-800">{r.customerName}</dd></div>
          <div><dt className="text-slate-500">Hạn thu</dt><dd className="font-medium text-slate-800">{dmy(r.dueDate)} {canW && r.remaining > 0 && <button onClick={changeDue} className="ml-1 font-normal text-blue-600 hover:underline">Đổi</button>}</dd></div>
          <div><dt className="text-slate-500">Trạng thái</dt><dd><Badge s={r.status} />{r.overdueDays > 0 && <span className="ml-1 text-red-600">{r.overdueDays} ngày</span>}</dd></div>
          <div><dt className="text-slate-500">Phụ trách</dt><dd className="font-medium text-slate-800">{r.ownerName}</dd></div></dl>
        {canW && r.remaining > 0 && <form onSubmit={pay} className="grid gap-3 rounded-xl border border-blue-100 bg-blue-50/40 p-3 md:grid-cols-2"><h3 className="text-sm font-semibold text-slate-800 md:col-span-2">Ghi nhận thu tiền</h3>
          <L t="Số tiền thu (₫)" hint={`Tối đa ${vnd(r.remaining)}`}><input className={inp} inputMode="numeric" required value={fmtNum(amount)} onChange={e => setAmount(e.target.value.replace(/\D/g, ''))} /></L>
          <L t="Ngày thu"><input type="date" className={inp} required max={today()} value={date} onChange={e => setDate(e.target.value)} /></L>
          <L t="Phương thức"><select className={inp} value={method} onChange={e => setMethod(e.target.value as PayMethod)}>{(Object.keys(METHOD_LABEL) as PayMethod[]).map(k => <option key={k} value={k}>{METHOD_LABEL[k]}</option>)}</select></L>
          <L t="Mã giao dịch / chứng từ"><input className={inp} maxLength={120} value={ref} onChange={e => setRef(e.target.value)} /></L>
          <L t="Ghi chú" wide><textarea className={`${area} !min-h-[56px]`} rows={2} maxLength={500} value={note} onChange={e => setNote(e.target.value)} /></L>
          <div className="md:col-span-2"><FormFooter busy={busy} label="Ghi nhận thu" onClose={onClose} /></div></form>}
        {canW && r.remaining > 0 && <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"><span className="text-slate-600">{r.reminderCount > 0 ? `Đã nhắc ${r.reminderCount} lần${r.lastReminderAt ? `, gần nhất ${new Date(r.lastReminderAt).toLocaleString('vi-VN')}` : ''}.` : 'Chưa nhắc nợ khách.'}</span><button type="button" onClick={() => setRemind(true)} className="h-8 shrink-0 rounded-md border border-blue-600 bg-white px-3 text-xs font-medium text-blue-700 hover:bg-blue-50">Nhắc nợ qua email</button></div>}
        <div><h3 className="mb-1 text-sm font-semibold text-slate-800">Các lần thu</h3>
          {d.payments.length === 0 ? <p className="text-sm text-slate-500">Chưa có lần thu nào.</p> : <ul className="divide-y divide-slate-100 text-[13px]">{d.payments.map(p => (
            <li key={p.id} className={`flex items-start justify-between gap-3 py-2 ${p.voided ? 'text-slate-400 line-through' : ''}`}>
              <div><div>{vnd(p.amount)} · {dmy(p.paidDate)} · {METHOD_LABEL[p.method]}{p.reference && ` · ${p.reference}`}</div><div className="text-xs text-slate-500 no-underline">Ghi bởi {p.recordedByName}{p.voided && ` · Đã hủy bởi ${p.voidedByName}: ${p.voidReason}`}</div></div>
              {canW && !p.voided && <button onClick={() => voidIt(p)} className="flex items-center gap-1 text-xs text-red-600" aria-label="Hủy khoản thu"><Trash2 size={14} />Hủy</button>}</li>))}</ul>}</div>
        <div><h3 className="mb-1 text-sm font-semibold text-slate-800">Lịch sử thay đổi</h3><ul className="space-y-1 border-l-2 border-slate-100 pl-3 text-[11px] leading-relaxed text-slate-500">{d.history.map(h => <li key={h.id}>{h.at ? new Date(h.at).toLocaleString('vi-VN') : ''} · {h.actorName}: {h.note}</li>)}</ul></div>
      </div>}
    </Modal>
    {remind && <RemindModal id={id} onClose={() => setRemind(false)} onDone={async () => { setRemind(false); await reload(); await onChanged(); }} />}
    </>
  );
}

function PlanModal({ contractId, onClose, onDone }: { contractId: string; onClose: () => void; onDone: () => void }) {
  const [sg, setSg] = useState<Suggest | null>(null), [rows, setRows] = useState<{ label: string; amount: string; dueDate: string }[]>([]), [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => { api<Suggest>(`/api/finance/contracts/${contractId}/plan`).then(x => { setSg(x); setRows(x.items.map(i => ({ label: i.label, amount: String(i.amount), dueDate: i.dueDate }))); }).catch(e => setErr(msg(e, 'Không tải được gợi ý.'))); }, [contractId]);
  const sum = rows.reduce((a, r) => a + (Number(r.amount) || 0), 0), diff = (sg?.value ?? 0) - sum;
  const set = (i: number, k: 'label' | 'amount' | 'dueDate', v: string) => setRows(rs => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await api(`/api/finance/contracts/${contractId}/plan`, { method: 'POST', json: { items: rows.map(r => ({ label: r.label, amount: Number(r.amount), dueDate: r.dueDate })) } }); notify.success('Đã lập kế hoạch thu.'); onDone(); }
    catch (x) { setErr(msg(x, 'Không lập được kế hoạch.')); } finally { setBusy(false); }
  }
  return (
    <Modal title={sg ? `Kế hoạch thu — ${sg.code}` : 'Kế hoạch thu'} onClose={onClose} wide>
      {!sg && !err && <p className="p-6 text-center text-sm text-slate-500">Đang tải…</p>}
      {sg && <form onSubmit={submit} className="space-y-3">
        <p className="text-sm text-slate-600">{sg.customerName} · Giá trị hợp đồng <b>{vnd(sg.value)}</b>. Tổng các đợt phải bằng đúng giá trị hợp đồng; mỗi đợt cần ngày đến hạn.</p>
        {rows.map((r, i) => (
          <div key={i} className="grid items-end gap-2 md:grid-cols-[1fr_9rem_9.5rem_auto]">
            <L t={`Đợt ${i + 1}`}><input className={inp} required maxLength={120} value={r.label} onChange={e => set(i, 'label', e.target.value)} /></L>
            <L t="Số tiền (₫)"><input className={inp} required inputMode="numeric" value={fmtNum(r.amount)} onChange={e => set(i, 'amount', e.target.value.replace(/\D/g, ''))} /></L>
            <L t="Hạn thu"><input type="date" className={inp} required value={r.dueDate} onChange={e => set(i, 'dueDate', e.target.value)} /></L>
            <button type="button" disabled={rows.length <= 1} onClick={() => setRows(rs => rs.filter((_, j) => j !== i))} className="h-10 px-2 text-red-600 disabled:opacity-30" aria-label="Xóa đợt"><Trash2 size={16} /></button></div>))}
        <button type="button" disabled={rows.length >= 12} onClick={() => setRows(rs => [...rs, { label: `Đợt ${rs.length + 1}`, amount: String(Math.max(0, diff)), dueDate: '' }])} className="flex items-center gap-1 text-sm text-blue-600 disabled:opacity-40"><Plus size={14} />Thêm đợt</button>
        <div className={`text-sm ${diff === 0 ? 'text-emerald-700' : 'text-red-600'}`}>{diff === 0 ? 'Tổng khớp giá trị hợp đồng.' : `Chênh lệch ${vnd(diff)} so với giá trị hợp đồng.`}</div>
        {err && <Alert>{err}</Alert>}
        <FormFooter busy={busy} label="Lưu kế hoạch thu" onClose={onClose} />
      </form>}
      {!sg && err && <Alert>{err}</Alert>}
    </Modal>
  );
}

function RemindModal({ id, onClose, onDone }: { id: string; onClose: () => void; onDone: () => Promise<void> }) {
  const [pv, setPv] = useState<{ to: string; subject: string; html: string } | null>(null), [to, setTo] = useState(''), [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => { api<{ to: string; subject: string; html: string }>(`/api/finance/receivables/${id}/reminder`).then(x => { setPv(x); setTo(x.to); }).catch(e => setErr(msg(e, 'Không soạn được email.'))); }, [id]);
  async function send(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await api(`/api/finance/receivables/${id}/reminder`, { method: 'POST', json: { to } }); notify.success('Đã gửi email nhắc nợ.'); await onDone(); }
    catch (x) { setErr(msg(x, 'Không gửi được email.')); } finally { setBusy(false); }
  }
  return (
    <Modal title="Nhắc nợ qua email" onClose={onClose} wide>
      {!pv && !err && <p className="p-6 text-center text-sm text-slate-500">Đang soạn…</p>}
      {pv && <form onSubmit={send} className="space-y-3">
        <L t="Email người nhận" hint={pv.to ? undefined : 'Khách hàng chưa có email — nhập email người nhận.'}><input type="email" required className={inp} value={to} onChange={e => setTo(e.target.value)} /></L>
        <div className="text-xs font-medium text-slate-600">Tiêu đề: <span className="font-normal">{pv.subject}</span></div>
        <iframe title="Xem trước email" sandbox="" srcDoc={pv.html} className="h-[26rem] w-full rounded-lg border border-slate-200 bg-white" />
        {err && <Alert>{err}</Alert>}
        <FormFooter busy={busy} label="Gửi email nhắc" onClose={onClose} />
      </form>}
      {!pv && err && <Alert>{err}</Alert>}
    </Modal>
  );
}
