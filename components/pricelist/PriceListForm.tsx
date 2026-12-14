'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { listGroups } from '@/lib/groups';
import { LIST_TYPE_LABEL } from '@/lib/price-list-core';
import type { PriceListDto, PriceListType } from '@/types/price-list';
import type { CustomerGroup } from '@/types/group';
import type { ActiveStatus } from '@/types/catalog';
import { CalendarRange, FileText, Loader2, Tags, Users } from 'lucide-react';
import { Alert, area, FormCard, inp, L, newRequestId } from '@/components/ui/form';
import { panel } from '@/components/ui/kit';
import { errMsg } from '@/components/catalog/shared';

/** Tạo / sửa bảng giá. Giá của từng mặt hàng được thiết lập ở trang chi tiết sau khi lưu. */
export default function PriceListForm({ initial }: { initial?: PriceListDto }) {
  const router = useRouter(), { profile } = useAuth(), rid = useRef(newRequestId());
  const [name, setName] = useState(initial?.name ?? ''), [type, setType] = useState<PriceListType>(initial?.type ?? 'standard'), [description, setDesc] = useState(initial?.description ?? ''), [scopeNote, setScope] = useState(initial?.scopeNote ?? '');
  const [startDate, setStart] = useState(initial?.startDate ?? ''), [endDate, setEnd] = useState(initial?.endDate ?? ''), [groupIds, setGroupIds] = useState<string[]>(initial?.customerGroupIds ?? []), [status, setStatus] = useState<ActiveStatus>(initial?.status ?? 'active');
  const [groups, setGroups] = useState<CustomerGroup[] | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  const org = profile?.organizationId;
  useEffect(() => { if (org) listGroups(org).then(setGroups).catch(() => setGroups([])); }, [org]);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (busy) return; setErr(null);
    if (!name.trim()) return setErr('Vui lòng nhập tên bảng giá.'); if (startDate && endDate && endDate < startDate) return setErr('Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.');
    setBusy(true);
    const json = { name, type, description, scopeNote, startDate, endDate, customerGroupIds: groupIds, status };
    try {
      if (initial) { await api(`/api/catalog/price-lists/${initial.id}`, { method: 'PATCH', json: { ...json, version: initial.version } }); router.push(`/products/price-lists/${initial.id}`); }
      else { const r = await api<{ id: string }>('/api/catalog/price-lists', { method: 'POST', json: { ...json, requestId: rid.current } }); router.push(`/products/price-lists/${r.id}`); }
    } catch (x) { setErr(errMsg(x, 'Không lưu được bảng giá.')); setBusy(false); }
  }
  const toggle = (id: string) => setGroupIds(g => (g.includes(id) ? g.filter(x => x !== id) : [...g, id]));
  return (<form onSubmit={submit} className="space-y-4" noValidate>{err && <Alert>{err}</Alert>}
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-4">
        <FormCard icon={FileText} title="Thông tin chung" sub="Tên, loại và mô tả bảng giá">
          <L t="Tên bảng giá *" wide><input className={inp} value={name} onChange={e => setName(e.target.value)} maxLength={150} autoFocus placeholder="Ví dụ: Bảng giá dịch vụ SEO 2027" /></L>
          <L t="Loại bảng giá"><select className={inp} value={type} onChange={e => setType(e.target.value as PriceListType)}>{Object.entries(LIST_TYPE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></L>
          <L t="Tiền tệ"><input className={`${inp} bg-slate-50`} value="VND" readOnly /></L>
          <L t="Mô tả" wide><textarea className={`${area} min-h-[100px]`} value={description} onChange={e => setDesc(e.target.value)} maxLength={500} /></L>
        </FormCard>
        <FormCard icon={CalendarRange} title="Hiệu lực và phạm vi" sub="Thời gian áp dụng và đối tượng được dùng bảng giá" tone="emerald">
          <L t="Ngày bắt đầu" hint="Để trống nếu có hiệu lực ngay."><input type="date" className={inp} value={startDate} onChange={e => setStart(e.target.value)} /></L>
          <L t="Ngày kết thúc" hint="Để trống nếu không giới hạn."><input type="date" className={inp} value={endDate} onChange={e => setEnd(e.target.value)} /></L>
          <L t="Phạm vi áp dụng" wide hint="Ví dụ: khu vực, kênh bán hàng, đối tượng."><input className={inp} value={scopeNote} onChange={e => setScope(e.target.value)} maxLength={200} /></L>
        </FormCard>
        <FormCard icon={Users} title="Nhóm khách hàng áp dụng" sub="Bấm để chọn nhiều nhóm" tone="violet">
          <div className="md:col-span-2">
            {groups === null ? <p className="text-xs text-slate-400">Đang tải nhóm…</p> : groups.length === 0 ? <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">Chưa có nhóm khách hàng nào.</p>
              : <div className="flex flex-wrap gap-2">{groups.map(g => <label key={g.id} className={`flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${groupIds.includes(g.id) ? 'border-blue-600 bg-blue-600 text-white shadow-sm' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'}`}>
                <input type="checkbox" className="sr-only" checked={groupIds.includes(g.id)} onChange={() => toggle(g.id)} />{g.name}</label>)}</div>}
            <p className="mt-3 text-xs text-slate-500">Để trống nếu bảng giá không giới hạn theo nhóm. Quy tắc chọn giá khi khách thuộc nhiều nhóm sẽ thiết lập ở bước giá theo nhóm.</p></div>
        </FormCard>
      </div>
      <div className="space-y-4 lg:sticky lg:top-4">
        <section className={`${panel} overflow-hidden`}>
          <div className="flex items-center gap-3 bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-4 text-white"><span className="grid h-10 w-10 place-items-center rounded-xl bg-white/20"><Tags size={20} /></span>
            <div><div className="text-xs text-blue-100">Bảng giá</div><div className="font-mono text-base font-bold">{initial?.code ?? 'Mã tự động'}</div></div></div>
          <div className="space-y-4 p-5">
            {!initial && <p className="rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-700">Mã được hệ thống tự sinh khi lưu. Giá từng mặt hàng được nhập ở trang chi tiết sau khi tạo.</p>}
            <L t="Trạng thái"><select className={inp} value={status} onChange={e => setStatus(e.target.value as ActiveStatus)}><option value="active">Đang hoạt động</option><option value="inactive">Ngừng hoạt động</option></select></L>
          </div>
        </section>
        <div className="flex gap-2">
          <button type="button" onClick={() => router.back()} className="h-11 flex-1 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50">Hủy</button>
          <button disabled={busy} className="flex h-11 flex-[2] items-center justify-center gap-2 rounded-xl bg-blue-600 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-70">{busy && <Loader2 size={15} className="animate-spin" />}{initial ? 'Lưu thay đổi' : 'Tạo bảng giá'}</button>
        </div>
      </div>
    </div></form>);
}
