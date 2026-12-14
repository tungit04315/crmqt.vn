'use client';
import { notify } from '@/components/ui/notify';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarClock, FileText, Loader2, Target, UserCog } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { api, ApiError } from '@/lib/api';
import { MANAGER_ROLES, OPP_SOURCES } from '@/lib/opportunity-core';
import type { AssignableUser, OpportunityDto } from '@/types/opportunity';
import { area, FormCard, inp, L } from '@/components/ui/form';
import CustomerPicker from './CustomerPicker';

const newId = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}-0000`);
const fmt = (n: string) => (n ? Number(n).toLocaleString('vi-VN') : '');
const vnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} ₫`;

export default function OpportunityForm({ initial, defaultCustomerId }: { initial?: OpportunityDto; defaultCustomerId?: string }) {
  const { profile } = useAuth(); const router = useRouter();
  const requestId = useRef(newId()); // giữ nguyên khi gửi lại → máy chủ không tạo bản ghi thứ hai
  const [title, setTitle] = useState(initial?.title ?? ''); const [customerId, setCustomerId] = useState(initial?.customerId ?? defaultCustomerId ?? '');
  const [description, setDescription] = useState(initial?.description ?? ''); const [value, setValue] = useState(String(initial?.value ?? ''));
  const [probability, setProbability] = useState(initial?.probability ?? 20); const [date, setDate] = useState(initial?.expectedCloseDate ?? '');
  const [source, setSource] = useState(initial?.source ?? 'Nhập thủ công'); const [ownerUid, setOwnerUid] = useState('');
  const [owners, setOwners] = useState<AssignableUser[]>([]); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);

  useEffect(() => { if (!initial && profile && MANAGER_ROLES.includes(profile.role)) api<{ users: AssignableUser[] }>('/api/users/assignable').then(r => setOwners(r.users)).catch(() => {}); }, [initial, profile]);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (busy) return;
    if (!title.trim()) return setErr('Vui lòng nhập tên cơ hội.');
    if (!customerId) return setErr('Vui lòng chọn khách hàng.');
    setBusy(true); setErr(null);
    const data = { title, customerId, description, value: Number(value || 0), probability, expectedCloseDate: date || null, source };
    try {
      if (initial) { await api(`/api/opportunities/${initial.id}`, { method: 'PATCH', json: { ...data, version: initial.version } }); notify.success(`Đã cập nhật cơ hội “${title.trim()}”.`); router.replace(`/opportunities/${initial.id}`); }
      else { const r = await api<{ id: string }>('/api/opportunities', { method: 'POST', json: { ...data, requestId: requestId.current, ownerUid: ownerUid || undefined } }); notify.success(`Đã tạo cơ hội “${title.trim()}”.`); router.replace(`/opportunities/${r.id}`); }
    } catch (x) { const m = x instanceof ApiError ? x.message : 'Không lưu được cơ hội.'; setErr(m); notify.error(m, 'Lưu cơ hội thất bại'); setBusy(false); }
  }
  const forecast = Number(value || 0) * probability / 100, tone = probability >= 70 ? 'bg-emerald-400' : probability >= 40 ? 'bg-amber-300' : 'bg-rose-300';
  return (<form onSubmit={submit} noValidate className="space-y-4">
    {err && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-600">{err}</div>}
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-4">
        <FormCard icon={FileText} title="Thông tin chung" sub="Cơ hội này là gì và dành cho khách hàng nào">
          <L t="Tên cơ hội *" wide><input className={inp} value={title} onChange={e => setTitle(e.target.value)} placeholder="VD: Thiết kế website cho Công ty ABC" autoFocus={!initial} /></L>
          <L t="Khách hàng *" wide><CustomerPicker value={customerId} onChange={setCustomerId} fallbackLabel={initial ? `${initial.customerCode} – ${initial.customerName}` : undefined} /></L>
          <L t="Mô tả" wide><textarea className={`${area} min-h-[120px]`} value={description} onChange={e => setDescription(e.target.value)} placeholder="Nhu cầu của khách, phạm vi dự kiến, lưu ý khi chăm sóc…" /></L>
        </FormCard>
        <FormCard icon={CalendarClock} title="Thời gian và nguồn" sub="Dự kiến chốt khi nào, khách đến từ đâu" tone="emerald">
          <L t="Ngày dự kiến chốt"><input type="date" className={inp} value={date} onChange={e => setDate(e.target.value)} /></L>
          <L t="Nguồn"><select className={inp} value={source} onChange={e => setSource(e.target.value)}>{[...new Set([source, ...OPP_SOURCES])].map(x => <option key={x}>{x}</option>)}</select></L>
        </FormCard>
        {!initial && owners.length > 1 && <FormCard icon={UserCog} title="Phân công" sub="Mặc định bạn là người phụ trách" tone="violet">
          <L t="Người phụ trách" wide><select className={inp} value={ownerUid} onChange={e => setOwnerUid(e.target.value)}>
            <option value="">Tôi ({profile?.displayName})</option>{owners.filter(u => u.uid !== profile?.uid).map(u => <option key={u.uid} value={u.uid}>{u.displayName}</option>)}</select></L></FormCard>}
      </div>
      <div className="space-y-4 lg:sticky lg:top-4">
        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-4 text-white">
            <div className="flex items-center gap-2 text-xs text-blue-100"><Target size={15} />Giá trị dự kiến</div>
            <div className="mt-1 text-2xl font-bold tracking-tight">{vnd(Number(value || 0))}</div>
            <div className="mt-1 text-xs text-blue-100">Doanh thu kỳ vọng ({probability}%): <b className="text-white">{vnd(forecast)}</b></div></div>
          <div className="space-y-5 p-5">
            <L t="Giá trị dự kiến (VND)"><div className="relative"><input inputMode="numeric" className={`${inp} pr-14 text-right text-base font-semibold`} value={fmt(value)} onChange={e => setValue(e.target.value.replace(/\D/g, '').slice(0, 13))} placeholder="0" /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400">VND</span></div></L>
            <div><div className="flex items-center justify-between text-xs font-semibold text-slate-700"><span>Xác suất thành công</span><span className="rounded-full bg-blue-50 px-2 py-0.5 text-sm text-blue-700">{probability}%</span></div>
              <input type="range" min={0} max={100} step={5} value={probability} onChange={e => setProbability(Number(e.target.value))} className="mt-3 w-full accent-blue-600" />
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full transition-all ${tone}`} style={{ width: `${probability}%` }} /></div>
              <div className="mt-1 flex justify-between text-[11px] text-slate-400"><span>Thấp</span><span>Cao</span></div></div>
          </div>
        </section>
        <div className="flex gap-2"><button type="button" onClick={() => router.back()} className="h-11 flex-1 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50">Hủy</button>
          <button disabled={busy} className="flex h-11 flex-[2] items-center justify-center gap-2 rounded-xl bg-blue-600 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-70">{busy && <Loader2 size={15} className="animate-spin" />}{initial ? 'Lưu thay đổi' : 'Tạo cơ hội'}</button></div>
      </div>
    </div></form>);
}
