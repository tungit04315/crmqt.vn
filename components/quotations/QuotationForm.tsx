'use client';
import { notify } from '@/components/ui/notify';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { LucideIcon } from 'lucide-react';
import { ArrowDown, ArrowUp, BadgePercent, CalendarClock, Loader2, Package, Plus, ReceiptText, ScrollText, ShieldAlert, Trash2, UserRound, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { api, ApiError } from '@/lib/api';
import { listContacts } from '@/lib/contacts';
import { addDays, computeQuotation, PAYMENT_PRESETS, TAX_RATES, vndToWords, type ItemInput } from '@/lib/quotation-core';
import { formatVnd, STATUS_LABEL } from '@/lib/opportunity-core';
import type { Contact } from '@/types/lead';
import type { OpportunityDetail, OpportunityDto } from '@/types/opportunity';
import type { ProductDto, QuotationDetail } from '@/types/quotation';
import type { EvaluateOut } from '@/types/pricing';
import { discountBp, discountLimitBp } from '@/lib/pricing-core';
import CustomerPicker from '@/components/opportunities/CustomerPicker';
import { today } from '@/components/opportunities/ui';
import ProductPicker from './ProductPicker';
import DescriptionModal from './DescriptionModal';
import { descHtml, plainToHtml, looksLikeHtml } from '@/lib/rich-text';

interface Row { key: string; productId: string | null; name: string; description: string; unit: string; quantity: string; unitPrice: string; discount: string; taxRate: number; discountAmount: string; policyCode: string; priceNote: string }
const uid = () => Math.random().toString(36).slice(2);
const newId = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}-0000`);
const emptyRow = (): Row => ({ key: uid(), productId: null, name: '', description: '', unit: 'cái', quantity: '1', unitPrice: '', discount: '0', taxRate: 10, discountAmount: '0', policyCode: '', priceNote: '' });
const dec = (s: string) => { const n = Number(s.replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : 0; };
const amt = (r: Row) => Number(r.discountAmount.replace(/\D/g, '') || 0);
const toItem = (r: Row): ItemInput => ({ productId: r.productId, name: r.name.trim(), description: r.description.trim(), unit: r.unit.trim(), quantity: dec(r.quantity), unitPrice: Number(r.unitPrice.replace(/\D/g, '') || 0), discountPercent: amt(r) > 0 ? 0 : Math.min(100, dec(r.discount)), taxRate: r.taxRate, ...(amt(r) > 0 ? { discountAmount: amt(r), policyCode: r.policyCode } : {}) });
const money = (s: string) => (s ? Number(s).toLocaleString('vi-VN') : '');
const inp = 'h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';
const tone = { blue: 'bg-blue-50 text-blue-600', emerald: 'bg-emerald-50 text-emerald-600', amber: 'bg-amber-50 text-amber-600', violet: 'bg-violet-50 text-violet-600', slate: 'bg-slate-100 text-slate-600' };
/** Thẻ nhóm nội dung của báo giá: tiêu đề có biểu tượng màu, thân tự do (không ép lưới) */
const Group = ({ title, hint, icon: Icon, color = 'blue', children }: { title: string; hint?: string; icon: LucideIcon; color?: keyof typeof tone; children: React.ReactNode }) => <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
  <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50/60 px-5 py-3.5"><span className={`grid h-9 w-9 place-items-center rounded-xl ${tone[color]}`}><Icon size={18} /></span><div><h3 className="text-sm font-semibold text-slate-900">{title}</h3>{hint && <p className="text-xs text-slate-500">{hint}</p>}</div></div>
  <div className="p-5">{children}</div></section>;
const L = ({ t, children, wide }: { t: string; children: React.ReactNode; wide?: boolean }) => <label className={`block text-xs font-semibold text-slate-700 ${wide ? 'md:col-span-2' : ''}`}>{t}<div className="mt-1 font-normal">{children}</div></label>;

export default function QuotationForm({ initial, defaultCustomerId, defaultOpportunityId }: { initial?: QuotationDetail; defaultCustomerId?: string; defaultOpportunityId?: string }) {
  const { profile } = useAuth(); const router = useRouter(); const requestId = useRef(newId());
  const q = initial?.quotation;
  const [customerId, setCustomerId] = useState(q?.customerId ?? defaultCustomerId ?? ''); const [opportunityId, setOpportunityId] = useState(q?.opportunityId ?? ''); const [contactId, setContactId] = useState(q?.contactId ?? '');
  const [title, setTitle] = useState(q?.title ?? ''); const [issueDate, setIssueDate] = useState(q?.issueDate ?? today()); const [validUntil, setValidUntil] = useState(q?.validUntil ?? addDays(today(), 30));
  const [paymentTerms, setPaymentTerms] = useState(q?.paymentTerms ?? ''); const [notes, setNotes] = useState(q?.notes ?? '');
  const [rows, setRows] = useState<Row[]>(() => q ? q.items.map(i => ({ key: uid(), productId: i.productId, name: i.name, description: i.description, unit: i.unit, quantity: String(i.quantity).replace('.', ','), unitPrice: String(i.unitPrice), discount: String(i.discountPercent).replace('.', ','), taxRate: i.taxRate, discountAmount: String(i.discountAmount ?? 0), policyCode: i.policyCode ?? '', priceNote: '' })) : [emptyRow()]);
  const [products, setProducts] = useState<ProductDto[] | null>(null); const [opps, setOpps] = useState<OpportunityDto[]>([]); const [contacts, setContacts] = useState<Contact[]>([]);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null); const [descRow, setDescRow] = useState<string | null>(null);

  useEffect(() => { api<{ items: ProductDto[] }>('/api/products?active=1').then(r => setProducts(r.items)).catch(() => setProducts([])); }, []);
  useEffect(() => { if (initial || !defaultOpportunityId) return; api<OpportunityDetail>(`/api/opportunities/${defaultOpportunityId}`).then(r => { setCustomerId(r.opportunity.customerId); setOpportunityId(r.opportunity.id); setTitle(t => t || `Báo giá – ${r.opportunity.title}`); }).catch(() => {}); }, [initial, defaultOpportunityId]);
  useEffect(() => {
    if (!customerId || !profile) { setOpps([]); setContacts([]); return; }
    api<{ items: OpportunityDto[] }>(`/api/opportunities?customerId=${encodeURIComponent(customerId)}`).then(r => setOpps(r.items)).catch(() => setOpps([]));
    listContacts(customerId, profile.organizationId).then(setContacts).catch(() => setContacts([]));
  }, [customerId, profile]);

  const rowsRef = useRef(rows); rowsRef.current = rows;
  const [pol, setPol] = useState<{ res: EvaluateOut; keys: string[] } | null>(null);
  /** Giá theo quy tắc xác định giá (bảng giá, giá theo nhóm khách hàng, ưu tiên nhóm) cho khách hàng + ngày lập; quy về giá chưa thuế vì báo giá cộng thuế riêng. */
  async function autoPrice(list: { key: string; itemId: string }[]) {
    if (!list.length) return;
    try {
      const r = await api<EvaluateOut>('/api/catalog/discounts/evaluate', { method: 'POST', json: { customerId: customerId || undefined, date: issueDate || undefined, lines: list.map(x => ({ itemId: x.itemId, quantity: 1 })) } });
      setRows(rs => rs.map(row => {
        const i = list.findIndex(x => x.key === row.key), l = i < 0 ? undefined : r.lines[i]; if (!l || l.error || l.unitPrice === null) return row;
        const pct = l.taxRateBp === null ? null : Math.round(l.taxRateBp / 100), net = l.priceIncludesTax && l.taxRateBp ? Math.round((l.unitPrice * 10000) / (10000 + l.taxRateBp)) : l.unitPrice;
        return { ...row, unitPrice: String(net), taxRate: pct !== null && TAX_RATES.includes(pct) ? pct : row.taxRate, priceNote: `${l.priceSourceName || 'Giá niêm yết'}${l.priceIncludesTax ? ' (đã quy về giá chưa thuế)' : ''}`, discountAmount: '0', policyCode: '' };
      }));
    } catch { /* không xác định được giá theo chính sách: giữ giá mặc định đã chọn */ }
  }
  const firstRun = useRef(true);
  useEffect(() => { // đổi khách hàng hoặc ngày lập: tính lại giá cho các dòng đang dùng giá tự động (dòng đã sửa tay thì giữ nguyên)
    if (firstRun.current) { firstRun.current = false; return; }
    void autoPrice(rowsRef.current.filter(r => r.productId && r.priceNote).map(r => ({ key: r.key, itemId: r.productId! })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId, issueDate]);
  const sig = rows.map(r => `${r.key}:${r.productId ?? ''}:${r.quantity}:${r.unitPrice}`).join('|');
  useEffect(() => { // xem trước chính sách chiết khấu theo khách hàng, ngày lập và giá hiện tại của các dòng lấy từ danh mục
    const elig = rows.filter(r => r.productId && dec(r.quantity) >= 1 && Number.isInteger(dec(r.quantity)) && Number(r.unitPrice.replace(/\D/g, '')) > 0).slice(0, 50);
    if (!elig.length) { setPol(null); return; }
    let live = true;
    const t = setTimeout(() => {
      api<EvaluateOut>('/api/catalog/discounts/evaluate', { method: 'POST', json: { customerId: customerId || undefined, date: issueDate || undefined, lines: elig.map(r => ({ itemId: r.productId, quantity: dec(r.quantity), unitPrice: Number(r.unitPrice.replace(/\D/g, '')) })) } })
        .then(res => { if (live) setPol({ res, keys: elig.map(r => r.key) }); }).catch(() => { if (live) setPol(null); });
    }, 600);
    return () => { live = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, customerId, issueDate]);
  function applyPolicies() {
    if (!pol) return;
    setRows(rs => rs.map(r => {
      const i = pol.keys.indexOf(r.key); if (i < 0) return r;
      const d = pol.res.discount.lineDiscounts[i] ?? 0, codes = pol.res.discount.applied.filter(a => a.lineIndexes.includes(i)).map(a => a.code).join(', ');
      return d > 0 ? { ...r, discountAmount: String(d), policyCode: codes, discount: '0' } : r.policyCode ? { ...r, discountAmount: '0', policyCode: '' } : r;
    }));
    notify.success('Đã áp dụng chính sách chiết khấu vào các dòng hàng.', undefined, 2500);
  }
  const calc = useMemo(() => computeQuotation(rows.map(toItem)), [rows]); // xem trước bằng đúng hàm tính của máy chủ; khi lưu, máy chủ tính lại
  const upd = (k: string, p: Partial<Row>) => setRows(rs => rs.map(r => (r.key === k ? { ...r, ...p } : r)));
  const move = (i: number, j: number) => setRows(rs => { const x = [...rs]; [x[i], x[j]] = [x[j], x[i]]; return x; });
  const pick = (k: string, p: ProductDto) => { upd(k, { productId: p.id, name: p.name, description: p.description && !looksLikeHtml(p.description) ? plainToHtml(p.description) : p.description, unit: p.unit, unitPrice: String(p.unitPrice), taxRate: p.taxRate, discount: '0', discountAmount: '0', policyCode: '', priceNote: '' }); void autoPrice([{ key: k, itemId: p.id }]); };

  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (busy) return;
    if (!customerId) return setErr('Vui lòng chọn khách hàng.'); if (!title.trim()) return setErr('Vui lòng nhập tiêu đề báo giá.');
    setBusy(true); setErr(null);
    const data = { customerId, opportunityId: opportunityId || null, contactId: contactId || null, title, issueDate, validUntil, paymentTerms, notes, items: rows.filter(r => r.name.trim() || r.unitPrice).map(toItem) };
    try {
      if (initial) { await api(`/api/quotations/${q!.id}`, { method: 'PATCH', json: { ...data, version: q!.version } }); notify.success(`Đã cập nhật báo giá “${title.trim()}”.`); router.replace(`/quotations/${q!.id}`); }
      else { const r = await api<{ id: string }>('/api/quotations', { method: 'POST', json: { ...data, requestId: requestId.current } }); notify.success(`Đã tạo báo giá “${title.trim()}”.`); router.replace(`/quotations/${r.id}`); }
    } catch (x) { const m = x instanceof ApiError ? x.message : 'Không lưu được báo giá.'; setErr(m); notify.error(m, 'Lưu báo giá thất bại'); setBusy(false); }
  }
  const t = calc.totals, bp = discountBp(t.discountTotal, t.subtotal), limitBp = discountLimitBp(profile?.role ?? ''), over = t.discountTotal > 0 && bp > limitBp;
  return (<form onSubmit={submit} noValidate className="space-y-4">
    {err && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-600">{err}</div>}
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-4">
    <Group icon={UserRound} title="Khách hàng và nội dung" hint="Báo giá liên kết với khách hàng và (nếu có) cơ hội bán hàng.">
      <div className="grid gap-4 md:grid-cols-2">
        <L t="Khách hàng *" wide><CustomerPicker value={customerId} onChange={id => { setCustomerId(id); setOpportunityId(''); setContactId(''); }} fallbackLabel={q ? `${q.customerCode} – ${q.customerName}` : undefined} /></L>
        <L t="Cơ hội bán hàng"><select className={inp} value={opportunityId} onChange={e => setOpportunityId(e.target.value)} disabled={!customerId}><option value="">{customerId ? '— Không gắn cơ hội —' : 'Chọn khách hàng trước'}</option>
          {opps.map(o => <option key={o.id} value={o.id}>{o.code} – {o.title} ({STATUS_LABEL[o.status]})</option>)}</select></L>
        <L t="Người nhận báo giá"><select className={inp} value={contactId} onChange={e => setContactId(e.target.value)} disabled={!customerId}><option value="">{contacts.length || !customerId ? '— Không chọn —' : 'Khách hàng chưa có người liên hệ'}</option>
          {contacts.map(c => <option key={c.id} value={c.id}>{c.name}{c.position ? ` – ${c.position}` : ''}</option>)}</select></L>
        <L t="Tiêu đề báo giá *" wide><input className={inp} value={title} onChange={e => setTitle(e.target.value)} placeholder="VD: Báo giá thiết kế website doanh nghiệp" /></L></div></Group>
    <Group icon={Package} color="emerald" title="Sản phẩm / dịch vụ" hint="Chọn từ danh mục hoặc nhập thủ công. Số tiền ở đây chỉ để xem trước — hệ thống tính lại chính xác khi lưu.">
      <div className="space-y-3">{rows.map((r, i) => { const ln = calc.items[i]; return (<div key={r.key} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
        <div className="flex flex-wrap items-center gap-2"><span className="grid h-6 w-6 place-items-center rounded-full bg-blue-600 text-xs font-bold text-white">{i + 1}</span>
          <input aria-label="Tên hàng hóa / dịch vụ" className={`${inp} min-w-[200px] flex-1`} value={r.name} placeholder="Tên hàng hóa / dịch vụ *" onChange={e => upd(r.key, { name: e.target.value })} />
          <ProductPicker products={products} onPick={p => pick(r.key, p)} />
          <span className="flex gap-1 text-slate-400"><button type="button" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label="Lên" className="rounded p-1 hover:bg-white disabled:opacity-30"><ArrowUp size={15} /></button>
            <button type="button" disabled={i === rows.length - 1} onClick={() => move(i, i + 1)} aria-label="Xuống" className="rounded p-1 hover:bg-white disabled:opacity-30"><ArrowDown size={15} /></button>
            <button type="button" onClick={() => setRows(rs => rs.filter(x => x.key !== r.key))} aria-label="Xóa dòng" className="rounded p-1 text-red-500 hover:bg-red-50"><Trash2 size={15} /></button></span></div>
        <button type="button" onClick={() => setDescRow(r.key)} aria-label="Soạn mô tả" className="mt-2 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-left hover:border-blue-400">
          {descHtml(r.description) ? <div className="doc-body doc-sm max-h-28 overflow-hidden" dangerouslySetInnerHTML={{ __html: descHtml(r.description) }} /> : <span className="text-xs text-slate-400">Mô tả (không bắt buộc) — bấm để soạn như trong Word</span>}
          {descHtml(r.description) && <span className="mt-1 block text-[11px] font-medium text-blue-600">Bấm để chỉnh sửa mô tả</span>}</button>
        <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-6">
          <L t="ĐVT"><input className={inp} value={r.unit} maxLength={20} onChange={e => upd(r.key, { unit: e.target.value })} /></L>
          <L t="Số lượng"><input inputMode="decimal" className={inp} value={r.quantity} onChange={e => upd(r.key, { quantity: e.target.value.replace(/[^\d.,]/g, ''), ...(amt(r) > 0 ? { discountAmount: '0', policyCode: '' } : {}) })} /></L>
          <L t="Đơn giá (VND)"><input inputMode="numeric" className={inp} value={money(r.unitPrice)} placeholder="0" onChange={e => upd(r.key, { unitPrice: e.target.value.replace(/\D/g, '').slice(0, 11), priceNote: '', ...(amt(r) > 0 ? { discountAmount: '0', policyCode: '' } : {}) })} />
            {r.priceNote && <span className="mt-1 block truncate text-[11px] font-medium text-blue-600" title={r.priceNote}>Giá: {r.priceNote}</span>}</L>
          <L t={amt(r) > 0 ? 'Chiết khấu (chính sách)' : 'Chiết khấu %'}>{amt(r) > 0
            ? <div className="flex h-10 items-center justify-between gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 text-sm font-semibold text-red-600"><span className="min-w-0 truncate" title={r.policyCode}>-{money(r.discountAmount)}{r.policyCode && <span className="ml-1 text-[11px] font-medium text-blue-600">{r.policyCode}</span>}</span>
              <button type="button" aria-label="Bỏ chiết khấu chính sách" onClick={() => upd(r.key, { discountAmount: '0', policyCode: '' })} className="rounded p-0.5 text-slate-500 hover:bg-white"><X size={14} /></button></div>
            : <input inputMode="decimal" className={inp} value={r.discount} onChange={e => upd(r.key, { discount: e.target.value.replace(/[^\d.,]/g, '') })} />}</L>
          <L t="Thuế GTGT"><select className={inp} value={r.taxRate} onChange={e => upd(r.key, { taxRate: Number(e.target.value) })}>{TAX_RATES.map(x => <option key={x} value={x}>{x}%</option>)}</select></L>
          <div className="text-xs font-medium text-slate-600">Thành tiền<div className="mt-1 flex h-10 items-center justify-end rounded-lg border border-slate-200 bg-white px-3 text-sm font-bold text-blue-700">{formatVnd(ln?.net ?? 0)}</div></div></div></div>); })}</div>
      <div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={() => setRows(rs => [...rs, emptyRow()])} className="flex h-10 items-center gap-1.5 rounded-lg border border-dashed border-blue-300 bg-blue-50/50 px-4 text-sm font-medium text-blue-700 hover:bg-blue-50"><Plus size={15} />Thêm dòng hàng</button>
        {rows.length >= 100 && <span className="text-xs text-red-500">Tối đa 100 dòng hàng.</span>}</div>
    </Group>
    <Group icon={ScrollText} color="slate" title="Điều kiện và ghi chú" hint="Hiển thị trên báo giá gửi khách">
      <div className="grid gap-3"><L t="Điều kiện thanh toán"><div className="mb-2 flex flex-wrap gap-1.5">{PAYMENT_PRESETS.map(p => <button type="button" key={p} onClick={() => setPaymentTerms(p)} className="rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-600 hover:bg-blue-50 hover:text-blue-700">{p.length > 42 ? `${p.slice(0, 42)}…` : p}</button>)}</div>
        <textarea className="min-h-[84px] w-full rounded-lg border border-slate-300 bg-white p-3 text-sm shadow-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" value={paymentTerms} onChange={e => setPaymentTerms(e.target.value)} maxLength={1000} /></L>
        <L t="Ghi chú (hiển thị trên báo giá)"><textarea className="min-h-[84px] w-full rounded-lg border border-slate-300 bg-white p-3 text-sm shadow-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" value={notes} onChange={e => setNotes(e.target.value)} maxLength={2000} /></L></div></Group>
      </div>
      <div className="space-y-4 lg:sticky lg:top-4">
        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-4 text-white"><div className="flex items-center gap-2 text-xs text-blue-100"><ReceiptText size={15} />Tổng cộng</div>
            <div className="mt-1 text-2xl font-bold tracking-tight">{formatVnd(t.grandTotal)}</div>{t.grandTotal > 0 && <p className="mt-1 text-xs italic text-blue-100">{vndToWords(t.grandTotal)}</p>}</div>
          <div className="space-y-2 p-5 text-sm">
            <div className="flex justify-between"><span className="text-slate-500">Cộng tiền hàng</span><span className="font-medium">{formatVnd(t.subtotal)}</span></div>
            {t.discountTotal > 0 && <div className="flex justify-between text-red-600"><span>Chiết khấu</span><span>-{formatVnd(t.discountTotal)}</span></div>}
            <div className="flex justify-between"><span className="text-slate-500">Sau chiết khấu</span><span className="font-medium">{formatVnd(t.netTotal)}</span></div>
            {t.taxBreakdown.map(x => <div key={x.rate} className="flex justify-between"><span className="text-slate-500">Thuế GTGT {x.rate}%</span><span>{formatVnd(x.tax)}</span></div>)}
            <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-bold text-blue-700"><span>Thành tiền</span><span>{formatVnd(t.grandTotal)}</span></div>
            <p className="pt-1 text-[11px] text-slate-400">Số liệu xem trước, hệ thống tính lại chính xác khi lưu.</p></div></section>
        {pol && <Group icon={BadgePercent} color="violet" title="Chính sách chiết khấu" hint="Theo nhóm khách hàng, sản phẩm và ngày lập">
          {pol.res.discount.applied.length === 0 ? <p className="text-xs text-slate-500">Không có chính sách nào phù hợp với khách hàng và các dòng hàng hiện tại.</p> : <div className="space-y-2">
            {pol.res.discount.applied.map(a => <div key={a.policyId} className="flex items-start justify-between gap-2 text-sm"><span className="min-w-0"><b className="text-xs text-blue-600">{a.code}</b> <span className="text-slate-700">{a.name}</span></span><span className="whitespace-nowrap font-semibold text-red-600">-{formatVnd(a.discount)}</span></div>)}
            <div className="flex justify-between border-t border-slate-100 pt-2 text-sm font-semibold"><span>Tổng giảm theo chính sách</span><span className="text-red-600">-{formatVnd(pol.res.discount.totalDiscount)}</span></div>
            <button type="button" onClick={applyPolicies} className="h-9 w-full rounded-lg bg-violet-600 text-sm font-semibold text-white hover:bg-violet-700">Áp dụng vào các dòng hàng</button>
            <p className="text-[11px] text-slate-400">Chiết khấu theo chính sách thay cho % nhập tay ở các dòng được áp dụng.</p></div>}</Group>}
        {over && <div role="alert" className="flex gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"><ShieldAlert size={18} className="mt-0.5 shrink-0" /><div><b>Vượt hạn mức chiết khấu</b><p className="mt-0.5 text-xs">Chiết khấu {(bp / 100).toLocaleString('vi-VN')}% vượt hạn mức {(limitBp / 100).toLocaleString('vi-VN')}% của vai trò của bạn. Cần Quản lý hoặc Giám đốc phê duyệt trước khi gửi khách hàng.</p></div></div>}
        <Group icon={CalendarClock} color="amber" title="Thời hạn">
          <div className="space-y-4"><L t="Ngày lập"><input type="date" className={inp} value={issueDate} onChange={e => setIssueDate(e.target.value)} /></L>
            <L t="Hiệu lực đến *"><input type="date" className={inp} value={validUntil} onChange={e => setValidUntil(e.target.value)} /></L>
            <div className="flex flex-wrap gap-1.5">{[7, 15, 30, 60].map(n => <button type="button" key={n} onClick={() => setValidUntil(addDays(issueDate || today(), n))} className="rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-600 hover:bg-blue-50 hover:text-blue-700">+{n} ngày</button>)}</div></div></Group>
        <div className="flex gap-2"><button type="button" onClick={() => router.back()} className="h-11 flex-1 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50">Hủy</button>
          <button disabled={busy} className="flex h-11 flex-[2] items-center justify-center gap-2 rounded-xl bg-blue-600 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-70">{busy && <Loader2 size={15} className="animate-spin" />}{initial ? 'Lưu thay đổi' : 'Lưu nháp'}</button></div>
      </div>
    </div>
    {descRow && (() => { const row = rows.find(x => x.key === descRow); return row ? <DescriptionModal title={row.name} initial={row.description} onClose={() => setDescRow(null)} onSave={h => upd(row.key, { description: h })} /> : null; })()}</form>);
}
