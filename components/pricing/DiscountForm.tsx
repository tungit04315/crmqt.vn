'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import type { CategoryDto, ItemDto } from '@/types/catalog';
import type { DiscountKind, DiscountPolicyDto } from '@/types/pricing';
import { BadgePercent, CalendarRange, FileText, Layers, Loader2, Percent, Banknote } from 'lucide-react';
import { Alert, area, fmtNum, FormCard, inp, L, newRequestId } from '@/components/ui/form';
import { panel } from '@/components/ui/kit';
import { errMsg, useApiData } from '@/components/catalog/shared';
import { GroupChips, ItemPicker, useGroupList } from './shared';

const asItems = (p?: DiscountPolicyDto): ItemDto[] => (p?.itemIds ?? []).map((id, k) => { const [code, ...n] = (p!.itemNames[k] ?? id).split(' – '); return { id, code, name: n.join(' – '), defaultPrice: 0 } as ItemDto; });
/** Tạo / sửa chính sách chiết khấu */
export default function DiscountForm({ initial }: { initial?: DiscountPolicyDto }) {
  const router = useRouter(), rid = useRef(newRequestId()), { groups } = useGroupList();
  const prod = useApiData<{ items: CategoryDto[] }>('/api/catalog/categories?type=product'), svc = useApiData<{ items: CategoryDto[] }>('/api/catalog/categories?type=service'), cats = [...(prod.data?.items ?? []), ...(svc.data?.items ?? [])];
  const [name, setName] = useState(initial?.name ?? ''), [description, setDesc] = useState(initial?.description ?? ''), [kind, setKind] = useState<DiscountKind>(initial?.kind ?? 'percent');
  const [value, setValue] = useState(initial ? (initial.kind === 'percent' ? String(initial.value / 100) : String(initial.value)) : ''), [stackable, setStack] = useState(initial?.stackable ?? false), [min, setMin] = useState(initial?.minOrderValue ? String(initial.minOrderValue) : '');
  const [groupIds, setGroupIds] = useState(initial?.customerGroupIds ?? []), [items, setItems] = useState(asItems(initial)), [catIds, setCatIds] = useState(initial?.categoryIds ?? []), [startDate, setStart] = useState(initial?.startDate ?? ''), [endDate, setEnd] = useState(initial?.endDate ?? ''), [status, setStatus] = useState(initial?.status ?? 'active');
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (busy) return; setErr(null);
    if (!name.trim()) return setErr('Vui lòng nhập tên chính sách.'); if (startDate && endDate && endDate < startDate) return setErr('Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.');
    let v: number;
    if (kind === 'percent') { const n = Number(value.replace(',', '.')); if (!value.trim() || !Number.isFinite(n) || n <= 0 || n > 100 || Math.round(n * 100) / 100 !== n) return setErr('Phần trăm chiết khấu phải lớn hơn 0 và tối đa 100 (tối đa 2 chữ số thập phân).'); v = Math.round(n * 100); }
    else { v = Number(value); if (!value || !(v > 0)) return setErr('Số tiền chiết khấu phải lớn hơn 0.'); }
    setBusy(true);
    const json = { name, description, kind, value: v, stackable, minOrderValue: min ? Number(min) : null, customerGroupIds: groupIds, itemIds: items.map(i => i.id), categoryIds: catIds, startDate, endDate, status };
    try {
      if (initial) { await api(`/api/catalog/discounts/${initial.id}`, { method: 'PATCH', json: { ...json, version: initial.version } }); router.push(`/products/discounts/${initial.id}`); }
      else { const r = await api<{ id: string }>('/api/catalog/discounts', { method: 'POST', json: { ...json, requestId: rid.current } }); router.push(`/products/discounts/${r.id}`); }
    } catch (x) { setErr(errMsg(x, 'Không lưu được chính sách.')); setBusy(false); }
  }
  const tgCat = (id: string) => setCatIds(c => (c.includes(id) ? c.filter(x => x !== id) : [...c, id]));
  const num = kind === 'percent' ? Number(value.replace(',', '.')) : Number(value), shown = !value || !Number.isFinite(num) ? '—' : kind === 'percent' ? `${num}%` : `${Math.round(num).toLocaleString('vi-VN')} ₫`;
  const chip = (on: boolean) => `flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${on ? 'border-blue-600 bg-blue-600 text-white shadow-sm' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'}`;
  const seg = (on: boolean) => `flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border text-sm font-medium transition ${on ? 'border-blue-600 bg-blue-600 text-white shadow-sm' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'}`;
  return (<form onSubmit={submit} className="space-y-4" noValidate>{err && <Alert>{err}</Alert>}
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-4">
        <FormCard icon={FileText} title="Thông tin chung" sub="Tên và mô tả chính sách">
          <L t="Tên chính sách *" wide><input className={inp} value={name} onChange={e => setName(e.target.value)} maxLength={150} autoFocus placeholder="Ví dụ: Ưu đãi khách hàng thân thiết" /></L>
          <L t="Mô tả" wide><textarea className={`${area} min-h-[100px]`} value={description} onChange={e => setDesc(e.target.value)} maxLength={500} /></L>
        </FormCard>
        <FormCard icon={CalendarRange} title="Hiệu lực" sub="Để trống ngày nếu áp dụng liên tục" tone="emerald">
          <L t="Ngày bắt đầu"><input type="date" className={inp} value={startDate} onChange={e => setStart(e.target.value)} /></L>
          <L t="Ngày kết thúc"><input type="date" className={inp} value={endDate} onChange={e => setEnd(e.target.value)} /></L>
        </FormCard>
        <FormCard icon={Layers} title="Phạm vi áp dụng" sub="Để trống một mục nghĩa là áp dụng cho tất cả" tone="violet">
          <div className="md:col-span-2"><div className="mb-2 text-xs font-semibold text-slate-700">Nhóm khách hàng</div><GroupChips groups={groups} value={groupIds} onChange={setGroupIds} /></div>
          <div className="md:col-span-2"><div className="mb-2 text-xs font-semibold text-slate-700">Nhóm sản phẩm / dịch vụ</div>{cats.length === 0 ? <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">Chưa có nhóm hàng nào.</p> : <div className="flex flex-wrap gap-2">{cats.map(c => <label key={c.id} className={chip(catIds.includes(c.id))}><input type="checkbox" className="sr-only" checked={catIds.includes(c.id)} onChange={() => tgCat(c.id)} />{c.name}</label>)}</div>}</div>
          <div className="md:col-span-2"><div className="mb-2 text-xs font-semibold text-slate-700">Mặt hàng cụ thể</div><ItemPicker value={items} onChange={setItems} /></div>
        </FormCard>
      </div>
      <div className="space-y-4 lg:sticky lg:top-4">
        <section className={`${panel} overflow-hidden`}>
          <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-4 text-white"><div className="flex items-center gap-2 text-xs text-blue-100"><BadgePercent size={15} />{initial ? initial.code : 'Mã tự động'}</div>
            <div className="mt-1 text-3xl font-bold tracking-tight">{shown}</div><div className="mt-0.5 text-xs text-blue-100">{stackable ? 'Cộng dồn với chính sách khác' : 'Không cộng dồn'}</div></div>
          <div className="space-y-4 p-5">
            <div><div className="mb-1.5 text-xs font-semibold text-slate-700">Loại chiết khấu</div>
              <div className="flex gap-2"><button type="button" aria-pressed={kind === 'percent'} className={seg(kind === 'percent')} onClick={() => { setKind('percent'); setValue(''); }}><Percent size={15} />Phần trăm</button>
                <button type="button" aria-pressed={kind === 'amount'} className={seg(kind === 'amount')} onClick={() => { setKind('amount'); setValue(''); }}><Banknote size={15} />Số tiền</button></div></div>
            <L t={kind === 'percent' ? 'Giá trị (%) *' : 'Số tiền (VND) *'}><div className="relative">{kind === 'percent' ? <input inputMode="decimal" aria-label="Giá trị" className={`${inp} pr-10 text-right text-base font-semibold`} value={value} onChange={e => setValue(e.target.value.replace(/[^\d.,]/g, '').slice(0, 6))} /> : <input inputMode="numeric" aria-label="Giá trị" className={`${inp} pr-14 text-right text-base font-semibold`} value={fmtNum(value)} onChange={e => setValue(e.target.value.replace(/\D/g, '').slice(0, 12))} />}
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400">{kind === 'percent' ? '%' : 'VND'}</span></div></L>
            <L t="Đơn hàng tối thiểu (VND)"><input inputMode="numeric" className={`${inp} text-right`} value={fmtNum(min)} placeholder="Không yêu cầu" onChange={e => setMin(e.target.value.replace(/\D/g, '').slice(0, 13))} /></L>
            <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-sm font-medium text-slate-700"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-blue-600" checked={stackable} onChange={e => setStack(e.target.checked)} /><span>Cho phép cộng dồn<span className="block text-xs font-normal text-slate-500">Nếu tắt, hệ thống chỉ chọn một chính sách có mức giảm lớn nhất. Chính sách cộng dồn được áp dụng thêm.</span></span></label>
            <L t="Trạng thái"><select className={inp} value={status} onChange={e => setStatus(e.target.value as 'active' | 'inactive')}><option value="active">Đang hoạt động</option><option value="inactive">Ngừng hoạt động</option></select></L>
          </div>
        </section>
        <div className="flex gap-2"><button type="button" onClick={() => router.back()} className="h-11 flex-1 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50">Hủy</button>
          <button disabled={busy} className="flex h-11 flex-[2] items-center justify-center gap-2 rounded-xl bg-blue-600 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-70">{busy && <Loader2 size={15} className="animate-spin" />}{initial ? 'Lưu thay đổi' : 'Tạo chính sách'}</button></div>
      </div>
    </div></form>);
}
