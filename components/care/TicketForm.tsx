'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Clock, Headset, Loader2, MessageSquareText, UserRound } from 'lucide-react';
import CustomerPicker from '@/components/opportunities/CustomerPicker';
import { useAuth } from '@/contexts/AuthContext';
import { api, ApiError } from '@/lib/api';
import { formatDateTime, initialDues } from '@/lib/care-core';
import { listContacts } from '@/lib/contacts';
import type { Contact } from '@/types/lead';
import { PRIORITIES, PRIORITY_LABEL, type TicketDto, type TicketPriority } from '@/types/care';
import { area, FormCard, L } from '@/components/ui/form';
import { inp, useCareMeta } from './ui';

const newId = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}-0000`);
const PRIO_ON: Record<TicketPriority, string> = { urgent: 'border-red-600 bg-red-600 text-white', high: 'border-orange-500 bg-orange-500 text-white', medium: 'border-blue-600 bg-blue-600 text-white', low: 'border-slate-600 bg-slate-600 text-white' };
const when = (ms: number) => formatDateTime(new Date(ms).toISOString());

/** Tạo mới (mặc định) hoặc sửa (truyền `initial`). `canSetPriority` chỉ áp dụng khi sửa: đổi ưu tiên là quyền của trưởng nhóm trở lên. */
export default function TicketForm({ initial, canSetPriority = true }: { initial?: TicketDto; canSetPriority?: boolean }) {
  const { profile } = useAuth(); const router = useRouter(); const { meta, err: metaErr } = useCareMeta();
  const requestId = useRef(newId()); // giữ nguyên khi gửi lại → máy chủ không tạo phiếu thứ hai
  const [title, setTitle] = useState(initial?.title ?? ''); const [description, setDescription] = useState(initial?.description ?? '');
  const [customerId, setCustomerId] = useState(initial?.customerId ?? ''); const [contactId, setContactId] = useState(initial?.contactId ?? '');
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? ''); const [priority, setPriority] = useState<TicketPriority>(initial?.priority ?? 'medium');
  const [departmentId, setDepartmentId] = useState(''); const [loaded, setLoaded] = useState<{ cid: string; list: Contact[] }>({ cid: '', list: [] });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!customerId || !profile) return;
    let on = true; listContacts(customerId, profile.organizationId).then(r => on && setLoaded({ cid: customerId, list: r })).catch(() => on && setLoaded({ cid: customerId, list: [] }));
    return () => { on = false; };
  }, [customerId, profile]);
  const contacts = loaded.cid === customerId ? loaded.list : []; // danh sách của khách hàng đang chọn (tránh hiển thị nhầm người liên hệ của khách cũ)
  const dues = useMemo(() => (initial ? null : initialDues(Date.now(), priority)), [initial, priority]);
  const needDept = !initial && meta?.scope.kind === 'company';

  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (busy) return;
    if (!title.trim()) return setErr('Vui lòng nhập tiêu đề yêu cầu.');
    if (!customerId) return setErr('Vui lòng chọn khách hàng.');
    if (!categoryId) return setErr('Vui lòng chọn danh mục yêu cầu.');
    if (needDept && !departmentId) return setErr('Vui lòng chọn phòng ban tiếp nhận.');
    setBusy(true); setErr(null);
    const data = { title, description, customerId, contactId: contactId || null, categoryId, priority };
    try {
      if (initial) { await api(`/api/care/tickets/${initial.id}`, { method: 'PATCH', json: { ...data, version: initial.version } }); router.replace(`/care/tickets/${initial.id}`); }
      else { const r = await api<{ id: string }>('/api/care/tickets', { method: 'POST', json: { ...data, requestId: requestId.current, departmentId: departmentId || undefined } }); router.replace(`/care/tickets/${r.id}`); }
    } catch (x) { setErr(x instanceof ApiError ? x.message : 'Không lưu được yêu cầu.'); setBusy(false); }
  }

  if (metaErr) return <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-600">{metaErr}</p>;
  if (!meta) return <p className="text-sm text-slate-500">Đang tải…</p>;
  if (!initial && !meta.can.create) return <p className="text-sm text-slate-500">Bạn không có quyền tạo yêu cầu hỗ trợ.</p>;
  const lockPrio = !!initial && !canSetPriority;
  return (<form onSubmit={submit} noValidate className="space-y-4">
    {err && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-600">{err}</div>}
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-4">
        <FormCard icon={MessageSquareText} title="Nội dung yêu cầu" sub="Khách đang gặp vấn đề gì">
          <L t="Tiêu đề *" wide><input className={inp} value={title} maxLength={200} onChange={e => setTitle(e.target.value)} placeholder="VD: Không đăng nhập được vào hệ thống" autoFocus={!initial} /></L>
          <L t="Mô tả chi tiết" wide><textarea className={`${area} min-h-[150px]`} maxLength={4000} value={description} onChange={e => setDescription(e.target.value)} placeholder="Các bước đã thử, thông báo lỗi, thời điểm xảy ra…" /></L>
        </FormCard>
        <FormCard icon={UserRound} title="Khách hàng" sub="Ai gửi yêu cầu và ai là đầu mối liên hệ" tone="emerald">
          <L t="Khách hàng *" wide><CustomerPicker value={customerId} onChange={id => { setCustomerId(id); setContactId(''); }} fallbackLabel={initial ? `${initial.customerCode} – ${initial.customerName}` : undefined} /></L>
          <L t="Người liên hệ" wide><select className={inp} value={contactId} disabled={!customerId} onChange={e => setContactId(e.target.value)}><option value="">{customerId ? '— Không chọn —' : 'Chọn khách hàng trước'}</option>
            {contacts.map(c => <option key={c.id} value={c.id}>{c.name}{c.isPrimary ? ' (liên hệ chính)' : ''}{c.phone ? ` – ${c.phone}` : ''}</option>)}
            {initial?.contactId && !contacts.some(c => c.id === initial.contactId) && customerId === initial.customerId && <option value={initial.contactId}>{initial.contactName}</option>}</select></L>
        </FormCard>
      </div>
      <div className="space-y-4 lg:sticky lg:top-4">
        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="flex items-center gap-3 bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-4 text-white"><span className="grid h-10 w-10 place-items-center rounded-xl bg-white/20"><Headset size={20} /></span>
            <div><div className="text-xs text-blue-100">Yêu cầu hỗ trợ</div><div className="font-mono text-base font-bold">{initial?.code ?? 'Mã tự động'}</div></div></div>
          <div className="space-y-4 p-5">
            <L t="Danh mục *"><select className={inp} value={categoryId} onChange={e => setCategoryId(e.target.value)}><option value="">— Chọn danh mục —</option>
              {meta.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}{initial && !meta.categories.some(c => c.id === initial.categoryId) && <option value={initial.categoryId}>{initial.categoryName}</option>}</select></L>
            {needDept && <L t="Phòng ban tiếp nhận *"><select className={inp} value={departmentId} onChange={e => setDepartmentId(e.target.value)}><option value="">— Chọn phòng ban —</option>{meta.departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></L>}
            <div><div className="text-xs font-semibold text-slate-700">Mức độ ưu tiên</div>
              <div className="mt-1.5 grid grid-cols-2 gap-2">{PRIORITIES.map(pr => <button type="button" key={pr} disabled={lockPrio} onClick={() => setPriority(pr)} aria-pressed={priority === pr}
                className={`h-10 rounded-lg border text-sm font-medium shadow-sm transition disabled:opacity-60 ${priority === pr ? PRIO_ON[pr] : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'}`}>{PRIORITY_LABEL[pr]}</button>)}</div>
              {lockPrio && <p className="mt-1.5 text-xs text-slate-400">Chỉ trưởng nhóm trở lên được đổi mức ưu tiên.</p>}</div>
          </div>
        </section>
        {dues && <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-sm">
          <div className="flex items-center gap-2 font-semibold text-amber-800"><Clock size={16} />Thời hạn xử lý dự kiến</div>
          <dl className="mt-2 space-y-1.5 text-slate-700"><div className="flex justify-between gap-2"><dt className="text-slate-500">Phản hồi trước</dt><dd className="font-semibold">{when(dues.firstResponseDueAt)}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-slate-500">Giải quyết trước</dt><dd className="font-semibold">{when(dues.resolveDueAt)}</dd></div></dl>
          <p className="mt-2 text-xs text-amber-700">Tính theo giờ làm việc (08:00–17:30, thứ Hai đến thứ Sáu) cho mức “{PRIORITY_LABEL[priority]}”.</p></section>}
        <div className="flex gap-2"><button type="button" onClick={() => router.back()} className="h-11 flex-1 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50">Hủy</button>
          <button disabled={busy} className="flex h-11 flex-[2] items-center justify-center gap-2 rounded-xl bg-blue-600 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-70">{busy && <Loader2 size={15} className="animate-spin" />}{initial ? 'Lưu thay đổi' : 'Tạo yêu cầu'}</button></div>
      </div>
    </div></form>);
}
