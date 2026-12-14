'use client';
import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { ITEM_STATUS_LABEL, TYPE_LABEL } from '@/lib/catalog-core';
import type { CategoryDto, CatalogType, ItemDto, TaxRateDto, UnitDto } from '@/types/catalog';
import { Banknote, FileText, Info, Loader2, NotebookPen, Package, Wrench, type LucideIcon } from 'lucide-react';
import { Alert, area, fmtNum, inp, L, newRequestId } from '@/components/ui/form';
import { panel } from '@/components/ui/kit';
import { Denied, errMsg, money, useApiData } from './shared';

function Card({ icon: Icon, title, sub, tone = 'blue', children }: { icon: LucideIcon; title: string; sub?: string; tone?: 'blue' | 'emerald' | 'amber' | 'slate'; children: React.ReactNode }) {
  const c = { blue: 'bg-blue-50 text-blue-600', emerald: 'bg-emerald-50 text-emerald-600', amber: 'bg-amber-50 text-amber-600', slate: 'bg-slate-100 text-slate-600' }[tone];
  return (<section className={`${panel} overflow-hidden`}>
    <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50/60 px-5 py-3.5"><span className={`grid h-9 w-9 place-items-center rounded-xl ${c}`}><Icon size={18} /></span>
      <div><h2 className="text-sm font-semibold text-slate-900">{title}</h2>{sub && <p className="text-xs text-slate-500">{sub}</p>}</div></div>
    <div className="grid gap-4 p-5 md:grid-cols-2">{children}</div></section>);
}

/** PS-02 / PS-03: thêm hoặc sửa sản phẩm / dịch vụ. Giá chỉ nhập khi tạo; sau đó đổi giá qua quy trình đổi giá. */
export default function ItemForm({ type, initial }: { type?: CatalogType; initial?: ItemDto }) {
  const router = useRouter(), t = initial?.type ?? type ?? 'product';
  const requestId = useRef(newRequestId()); // giữ nguyên khi gửi lại → máy chủ không tạo bản ghi thứ hai
  const cats = useApiData<{ items: CategoryDto[]; can: { edit: boolean } }>(`/api/catalog/categories?type=${t}`), units = useApiData<{ items: UnitDto[] }>('/api/catalog/units'), taxes = useApiData<{ items: TaxRateDto[] }>('/api/catalog/tax-rates');
  const [name, setName] = useState(initial?.name ?? ''); const [categoryId, setCategoryId] = useState(initial?.categoryId ?? ''); const [unitId, setUnitId] = useState(initial?.unitId ?? '');
  const [shortDescription, setShort] = useState(initial?.shortDescription ?? ''); const [description, setDesc] = useState(initial?.description ?? ''); const [taxRateId, setTax] = useState(initial?.taxRateId ?? '');
  const [includes, setIncludes] = useState(initial?.priceIncludesTax ?? false); const [price, setPrice] = useState('0'); const [status, setStatus] = useState(initial?.status ?? 'active'); const [note, setNote] = useState(initial?.note ?? '');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  if (cats.denied || units.denied) return <Denied />;
  if (cats.data && !cats.data.can.edit) return <Denied message="Bạn chỉ có quyền xem danh mục sản phẩm & dịch vụ." />;

  const catOpts = (cats.data?.items ?? []).filter(c => c.status === 'active' || c.id === initial?.categoryId), unitOpts = (units.data?.items ?? []).filter(u => u.status === 'active' || u.id === initial?.unitId);
  const taxOpts = (taxes.data?.items ?? []).filter(x => x.status === 'active' || x.id === initial?.taxRateId);
  const ready = !!cats.data && !!units.data;
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (busy) return;
    if (!name.trim()) return setErr('Vui lòng nhập tên.'); if (!categoryId) return setErr('Vui lòng chọn nhóm.'); if (!unitId) return setErr('Vui lòng chọn đơn vị tính.');
    setBusy(true); setErr(null);
    const data = { name, categoryId, unitId, shortDescription, description, taxRateId: taxRateId || null, priceIncludesTax: includes, status, note };
    try {
      if (initial) { await api(`/api/catalog/items/${initial.id}`, { method: 'PATCH', json: { ...data, version: initial.version } }); router.replace(`/products/${initial.id}`); }
      else { const r = await api<{ id: string }>('/api/catalog/items', { method: 'POST', json: { ...data, type: t, defaultPrice: Number(price || 0), requestId: requestId.current } }); router.replace(`/products/${r.id}`); }
    } catch (x) { setErr(errMsg(x, 'Không lưu được.')); setBusy(false); }
  }
  const noun = t === 'product' ? 'sản phẩm' : 'dịch vụ', TypeIcon = t === 'product' ? Package : Wrench;
  return (<form onSubmit={submit} noValidate className="space-y-4">
    {(err || cats.err || units.err) && <Alert>{err ?? cats.err ?? units.err}</Alert>}
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-4">
        <Card icon={Info} title="Thông tin chung" sub={`Tên, nhóm và mã định danh của ${noun}`}>
          <L t={`Tên ${noun} *`} wide><input className={inp} value={name} onChange={e => setName(e.target.value)} maxLength={200} autoFocus placeholder={t === 'product' ? 'Ví dụ: Thẻ NFC cao cấp' : 'Ví dụ: Thiết kế website trọn gói'} /></L>
          <L t={`Nhóm ${noun} *`}><select className={inp} value={categoryId} onChange={e => setCategoryId(e.target.value)}><option value="">{ready ? '— Chọn nhóm —' : 'Đang tải…'}</option>{catOpts.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            {ready && !catOpts.length && <span className="mt-1 block font-normal text-amber-600">Chưa có nhóm. <Link href={t === 'product' ? '/products/product-groups' : '/products/service-groups'} className="underline">Tạo nhóm trước</Link>.</span>}</L>
          <L t="Đơn vị tính *"><select className={inp} value={unitId} onChange={e => setUnitId(e.target.value)}><option value="">{ready ? '— Chọn đơn vị —' : 'Đang tải…'}</option>{unitOpts.map(u => <option key={u.id} value={u.id}>{u.name} ({u.symbol})</option>)}</select>
            {ready && !unitOpts.length && <span className="mt-1 block font-normal text-amber-600">Chưa có đơn vị. <Link href="/products/units" className="underline">Tạo đơn vị trước</Link>.</span>}</L>
        </Card>
        <Card icon={FileText} title="Mô tả" sub="Hiển thị trong báo giá và trang chi tiết" tone="emerald">
          <L t="Mô tả ngắn" wide><input className={inp} value={shortDescription} onChange={e => setShort(e.target.value)} maxLength={300} placeholder="Một câu giới thiệu ngắn gọn" /></L>
          <L t="Mô tả chi tiết" wide><textarea className={`${area} min-h-[130px]`} value={description} onChange={e => setDesc(e.target.value)} maxLength={5000} /></L>
        </Card>
        <Card icon={NotebookPen} title="Ghi chú nội bộ" sub="Chỉ nhân viên thấy, không hiện cho khách" tone="slate">
          <L t="Ghi chú" wide><textarea className={area} value={note} onChange={e => setNote(e.target.value)} maxLength={1000} /></L>
        </Card>
      </div>
      <div className="space-y-4 lg:sticky lg:top-4">
        <section className={`${panel} overflow-hidden`}>
          <div className="flex items-center gap-3 bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-4 text-white"><span className="grid h-10 w-10 place-items-center rounded-xl bg-white/20"><TypeIcon size={20} /></span>
            <div><div className="text-xs text-blue-100">{TYPE_LABEL[t]}</div><div className="font-mono text-base font-bold">{initial?.code ?? 'Mã tự động'}</div></div></div>
          <div className="space-y-4 p-5">
            {!initial && <p className="rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-700">Mã được hệ thống tự sinh khi lưu.</p>}
            <L t="Trạng thái"><select className={inp} value={status} onChange={e => setStatus(e.target.value as 'active' | 'inactive')}>{Object.entries(ITEM_STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></L>
          </div>
        </section>
        <section className={`${panel} overflow-hidden`}>
          <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50/60 px-5 py-3.5"><span className="grid h-9 w-9 place-items-center rounded-xl bg-amber-50 text-amber-600"><Banknote size={18} /></span>
            <div><h2 className="text-sm font-semibold text-slate-900">Giá và thuế</h2><p className="text-xs text-slate-500">Thông tin thương mại</p></div></div>
          <div className="space-y-4 p-5">
            {initial ? <L t="Giá bán mặc định" hint="Muốn đổi giá, dùng nút “Đổi giá” ở trang chi tiết để có lịch sử và phê duyệt."><input className={`${inp} bg-slate-50 font-semibold`} value={money(initial.defaultPrice)} readOnly /></L>
              : <L t="Giá bán mặc định (VND)" hint="Giá ban đầu. Các lần đổi sau sẽ được ghi lịch sử và có thể cần phê duyệt."><div className="relative"><input inputMode="numeric" className={`${inp} pr-14 text-right text-base font-semibold`} value={fmtNum(price)} onChange={e => setPrice(e.target.value.replace(/\D/g, '').slice(0, 13))} /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400">VND</span></div></L>}
            <L t="Thuế áp dụng"><select className={inp} value={taxRateId} onChange={e => setTax(e.target.value)}><option value="">Không áp dụng</option>{taxOpts.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
              {taxes.data && !taxes.data.items.length && <span className="mt-1 block font-normal text-slate-400">Chưa có mức thuế nào được khai báo.</span>}</L>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-sm font-medium text-slate-700"><input type="checkbox" checked={includes} onChange={e => setIncludes(e.target.checked)} className="h-4 w-4 accent-blue-600" />Giá bán đã bao gồm thuế</label>
          </div>
        </section>
        <div className="flex gap-2">
          <button type="button" onClick={() => router.back()} className="h-11 flex-1 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50">Hủy</button>
          <button disabled={busy} className="flex h-11 flex-[2] items-center justify-center gap-2 rounded-xl bg-blue-600 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-70">{busy && <Loader2 size={15} className="animate-spin" />}{initial ? 'Lưu thay đổi' : `Tạo ${noun}`}</button>
        </div>
      </div>
    </div></form>);
}
