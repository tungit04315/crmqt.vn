'use client';
import { notify } from '@/components/ui/notify';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { getCustomer } from '@/lib/customers';
import { listContacts } from '@/lib/contacts';
import { FEATURE_CATALOG } from '@/lib/contract-doc/features';
import { KIND_LABEL, parseDocContract, seoSchedule, STEP_LABEL, STEPS, suggestContractNumber, webAmounts, type Step } from '@/lib/contract-doc/model';
import { defaultInstallments, lastCondOf, condMiddle, MAX_INSTALLMENTS, seoInstallments, tickInstallments, webInstallments } from '@/lib/contract-doc/payment';
import { calcTickAmounts, formatVnd, TICK_DEFAULTS } from '@/lib/contract-doc/tick-model';
import { soTienBangChu } from '@/lib/contract-doc/words';
import type { ContractDocData, ContractKind } from '@/lib/contract-doc/types';
import CustomerPicker from '@/components/opportunities/CustomerPicker';
import { area, fmtNum, inp, L, newRequestId } from '@/components/ui/form';
import { ActionBar, Group, PaymentEditor, SideSummary, Stepper, Tile } from './WizardKit';
import type { Contact } from '@/types/lead';
import type { ContractDetail } from '@/types/contract';
import { btn, errMsg } from './ui';
import { canEditPartyB } from '@/lib/contract-core';
import { Lock } from 'lucide-react';
import DescriptionModal from '@/components/quotations/DescriptionModal';
import { descHtml } from '@/lib/rich-text';
import { SCOPE_MAX_HTML } from '@/lib/contract-doc/model';

type Dict = Record<string, string>;
interface Inst { percent: string; condition: string }
const inst0 = (k: ContractKind): Inst[] => defaultInstallments(k).map(x => ({ percent: String(x.percent), condition: x.condition }));
interface Feat { id: string; name: string; description: string; included: boolean; custom?: boolean }
interface F { customerId: string; contactId: string; contractNumber: string; numberTouched: boolean; numberReset?: number; signDate: string; signPlace: string; partyA: Dict; partyB: Dict; content: Dict; features: Feat[]; installments: Inst[] }

const today = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10); // ngày theo giờ Việt Nam
const str = (v: unknown) => (v === undefined || v === null ? '' : String(v));
const dict = (o: object | undefined): Dict => Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [k, str(v)]));
const EMPTY_A: Dict = { companyName: '', taxCode: '', representativeTitle: 'Ông', representativeName: '', representativePosition: '', address: '', phone: '', email: '' };
const EMPTY_B: Dict = { companyName: '', taxCode: '', address: '', hotline: '', email: '', bankAccount: '', bankName: '', bankHolder: '', representativeTitle: 'Ông', representativeName: '', representativePosition: '' };
const CONTENT0: Record<ContractKind, Dict> = {
  web: { contractValue: '', vatPercent: '8', demoDays: '7', acceptanceDays: '3', domainNote: '', hostingNote: '', extraServicesNote: 'Không có', effectiveDate: '', liquidationDate: '' },
  seo: { keywordsScope: '', articleCount: '', reportFrequency: 'Hàng tháng', timeline: '', specialRequirements: 'Không có', contractValue: '', vatIncluded: 'included', lateInterestPercent: '0.05', acceptanceDays: '5', freeRevisions: '2', confidentialityYears: '2', effectiveDate: '' },
  tick: { fanpageName: '', fanpageUrl: '', serviceFee: '', vatPercent: String(TICK_DEFAULTS.vatPercent), minCardBalance: String(TICK_DEFAULTS.minCardBalance), viaDays: String(TICK_DEFAULTS.viaDays), warrantyMonths: String(TICK_DEFAULTS.warrantyMonths), validityMonths: String(TICK_DEFAULTS.validityMonths), refundWeeks: String(TICK_DEFAULTS.refundWeeks), additionalAgreement: '' },
};
const initial = (kind: ContractKind): F => ({ customerId: '', contactId: '', contractNumber: '', numberTouched: false, signDate: today(), signPlace: 'Hà Nội', partyA: { ...EMPTY_A }, partyB: { ...EMPTY_B }, content: { ...CONTENT0[kind] }, installments: inst0(kind),
  features: FEATURE_CATALOG.map(f => ({ ...f, included: true })) });
const fromDoc = (d: Exclude<ContractDocData, { kind: 'custom' }>, customerId: string, contactId: string): F => {
  const f = initial(d.kind), inc = d.kind === 'web' ? d.features ?? [] : [];
  return { ...f, customerId, contactId, contractNumber: d.contractNumber, numberTouched: true, signDate: d.signDate, signPlace: d.signPlace ?? '', partyA: { ...EMPTY_A, ...dict(d.partyA) }, partyB: { ...EMPTY_B, ...dict(d.partyB) }, content: { ...CONTENT0[d.kind], ...dict(d.content) }, installments: (d.kind === 'seo' ? seoInstallments(d.content) : d.kind === 'web' ? webInstallments(d.content) : tickInstallments(d.content)).map(x => ({ percent: str(x.percent), condition: x.condition })),
    features: d.kind === 'web' ? [...FEATURE_CATALOG.map(c => { const m = inc.find(x => x.name === c.name); return { ...c, description: m?.description ?? c.description, included: !!m }; }), ...inc.filter(x => !FEATURE_CATALOG.some(c => c.name === x.name)).map(x => ({ id: `c-${x.name}`, name: x.name, description: x.description ?? '', included: true, custom: true }))] : f.features };
};
const toPayload = (kind: ContractKind, f: F) => ({ contractNumber: f.contractNumber, signDate: f.signDate, signPlace: f.signPlace, partyA: f.partyA, partyB: f.partyB, content: { ...f.content, installments: f.installments },
  features: f.features.filter(x => x.included).map(x => ({ name: x.name, description: x.description })), kind });

/** Wizard dùng chung cho Web / SEO / Tích xanh. Mọi kiểm tra dùng CÙNG hàm parseDocContract với máy chủ (máy chủ luôn kiểm tra lại). */
export default function ContractWizard({ mode, kind: kindProp, quotationId }: { mode: 'create' | 'edit'; kind?: ContractKind; quotationId?: string }) {
  const { id } = useParams<{ id: string }>(); const router = useRouter(); const { profile } = useAuth(); const requestId = useRef(newRequestId());
  const [kind, setKind] = useState<ContractKind | null>(kindProp ?? null); const [f, setF] = useState<F | null>(null); const [version, setVersion] = useState(0);
  const [stepIx, setStepIx] = useState(0); const [contacts, setContacts] = useState<Contact[]>([]); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null); const [fatal, setFatal] = useState<string | null>(null);
  const [scopeOpen, setScopeOpen] = useState(false); const [locked, setLocked] = useState(false); const [quoteCode, setQuoteCode] = useState('');

  useEffect(() => { // nạp dữ liệu ban đầu
    if (mode === 'edit') { api<ContractDetail>(`/api/contracts/${id}`).then(d => {
      if (!d.doc || !d.can.edit) { setFatal(d.doc ? 'Chỉ chỉnh sửa trực tiếp được hợp đồng ở trạng thái dự thảo và khi bạn có quyền.' : 'Hợp đồng này không tạo theo loại Web/SEO/Tích xanh.'); return; }
      if (d.doc.kind === 'custom') { setFatal('Hợp đồng này tạo từ mẫu tùy chỉnh, hãy mở bằng trang chỉnh sửa của hợp đồng.'); return; }
      setKind(d.doc.kind); setVersion(d.contract.version); setLocked(!!d.contract.quotationId); setF(fromDoc(d.doc, d.contract.customerId, d.contract.contactId ?? ''));
    }).catch(e => setFatal(errMsg(e, 'Không tải được hợp đồng.'))); return; }
    if (!kindProp) return;
    const base = initial(kindProp);
    Promise.all([api<{ partyB: Dict }>('/api/contracts/defaults'), quotationId ? api<{ quotation: { status: string; code: string; customerId: string; contactId: string | null; grandTotal: number } }>(`/api/quotations/${quotationId}`) : Promise.resolve(null)]).then(([d, q]) => {
      if (q && q.quotation.status !== 'accepted') { setFatal('Chỉ tạo được hợp đồng từ báo giá ở trạng thái “Khách chấp nhận”.'); return; }
      const next = { ...base, partyB: { ...EMPTY_B, ...dict(d.partyB) } };
      if (q) { setLocked(true); setQuoteCode(q.quotation.code); next.customerId = q.quotation.customerId; next.contactId = q.quotation.contactId ?? ''; const fee = String(q.quotation.grandTotal || ''); if (kindProp === 'tick') next.content.serviceFee = fee; else next.content.contractValue = fee; }
      setF(next);
    }).catch(e => setFatal(errMsg(e, 'Không tải được dữ liệu ban đầu.')));
  }, [mode, id, kindProp, quotationId]);
  useEffect(() => { if (f?.customerId && profile) listContacts(f.customerId, profile.organizationId).then(setContacts).catch(() => setContacts([])); else setContacts([]); }, [f?.customerId, profile]);

  const steps: Step[] = kind ? STEPS[kind] : [];
  const patch = (fn: (x: F) => F) => setF(x => (x ? fn(x) : x));
  const setA = (k: string, v: string) => patch(x => ({ ...x, partyA: { ...x.partyA, [k]: v } }));
  const setB = (k: string, v: string) => patch(x => ({ ...x, partyB: { ...x.partyB, [k]: v } }));
  const setInst = (i: number, p: Partial<Inst>) => patch(x => ({ ...x, installments: x.installments.map((r, k) => (k === i ? { ...r, ...p } : r)) }));
  const addInst = () => patch(x => { // đợt cuối cũ nhường một nửa phần còn lại cho đợt mới
    const list = x.installments; if (list.length >= MAX_INSTALLMENTS) return x;
    const used = list.slice(0, -1).reduce((s, r) => s + (Number(r.percent.replace(',', '.')) || 0), 0), rest = Math.max(0, 100 - used), half = Math.floor(rest / 2);
    const prev = list[list.length - 1];
    const mid: Inst = { percent: String(half), condition: list.length > 1 && prev.condition === lastCondOf(kind!) ? condMiddle(list.length) : prev.condition };
    return { ...x, installments: [...list.slice(0, -1), mid, { percent: '', condition: lastCondOf(kind!) }] };
  });
  const delInst = (i: number) => patch(x => ({ ...x, installments: x.installments.length > 1 ? x.installments.filter((_, k) => k !== i) : x.installments }));
  const setC = (k: string, v: string) => patch(x => ({ ...x, content: { ...x.content, [k]: v } }));
  // số hợp đồng tự gợi ý theo ngày ký + người đại diện Bên A cho tới khi người dùng sửa tay
  // số hợp đồng: gợi ý tạm ở máy, rồi hỏi server số thứ tự kế tiếp (đếm các số đã dùng) cho tới khi người dùng sửa tay
  const sugKey = kind && f && !f.numberTouched ? `${kind}|${f.signDate}|${f.partyA.representativeName}|${f.numberReset ?? 0}` : '';
  useEffect(() => {
    if (!sugKey || !kind || !f) return;
    const [, date, rep] = sugKey.split('|'); let live = true;
    const local = suggestContractNumber(kind, date, rep); if (local && local !== f.contractNumber) patch(x => (x.numberTouched ? x : { ...x, contractNumber: local }));
    if (!local) return;
    const t = setTimeout(() => { api<{ number: string }>(`/api/contracts/next-number?kind=${kind}&signDate=${encodeURIComponent(date)}&rep=${encodeURIComponent(rep)}`).then(r => { if (live && r.number) patch(x => (x.numberTouched ? x : { ...x, contractNumber: r.number })); }).catch(() => undefined); }, 400);
    return () => { live = false; clearTimeout(t); };
  }, [sugKey]); // eslint-disable-line react-hooks/exhaustive-deps

  async function pickCustomer(cid: string) {
    patch(x => ({ ...x, customerId: cid, contactId: '' })); if (!profile) return;
    const c = await getCustomer(cid, profile.organizationId).catch(() => null); if (!c) return;
    patch(x => ({ ...x, partyA: { ...x.partyA, companyName: c.companyName || c.name, taxCode: c.taxCode, address: [c.address, c.district, c.province].filter(Boolean).join(', '), phone: c.phone, email: c.email, representativeName: x.partyA.representativeName || c.representative } }));
  }
  const amounts = useMemo(() => {
    if (!f || !kind) return null; const n = (s: string) => Number(s.replace(/\D/g, '')) || 0, c = f.content;
    const sched = (v: number) => seoSchedule(v, f.installments.map(x => ({ percent: Number(x.percent.replace(',', '.')) || 0, condition: x.condition })));
    if (kind === 'web') { const v = n(c.contractValue), vat = Number(c.vatPercent) || 0; return { total: v, vat: webAmounts(v, vat).vat, schedule: sched(v) }; }
    if (kind === 'seo') { const v = n(c.contractValue); return { total: v, schedule: sched(v) }; }
    const t = calcTickAmounts({ serviceFee: n(c.serviceFee), vatPercent: Number(c.vatPercent) || 0 }); return { total: t.total, vat: t.vatAmount, schedule: sched(t.total) };
  }, [f, kind]);

  /** Trả về lỗi nếu dữ liệu chưa hợp lệ ở bước `upTo` hoặc các bước trước nó. */
  function problem(upTo: number): string | null {
    if (!f || !kind) return null;
    if (!f.customerId) return upTo >= 0 ? 'Vui lòng chọn khách hàng.' : null;
    const r = parseDocContract(kind, toPayload(kind, f)); if (r.ok) return null;
    const at = r.step ? steps.indexOf(r.step) : 0; return at <= upTo ? r.error : null;
  }
  const warn = (m: string) => { setErr(m); notify.warning(m, 'Vui lòng kiểm tra lại', 3000); };
  function next() { const e = problem(stepIx); if (e) { warn(e); return; } setErr(null); setStepIx(i => i + 1); }
  async function save() {
    if (busy || !f || !kind) return; const e = problem(steps.length); if (e) { warn(e); return; } setBusy(true); setErr(null);
    try {
      const payload = toPayload(kind, f), doc = (({ kind: _k, ...rest }) => rest)(payload);
      if (mode === 'edit') { await api(`/api/contracts/${id}`, { method: 'PATCH', json: { doc: { ...doc, kind }, version } }); notify.success('Đã cập nhật hợp đồng.'); router.push(`/contracts/${id}`); }
      else { const r = await api<{ id: string }>('/api/contracts', { method: 'POST', json: { docKind: kind, doc: { ...doc, kind }, customerId: f.customerId, contactId: f.contactId || null, quotationId: quotationId || undefined, requestId: requestId.current } }); notify.success('Đã tạo hợp đồng.'); router.push(`/contracts/${r.id}`); }
    } catch (x) { const m = errMsg(x); setErr(m); notify.error(m, 'Lưu hợp đồng thất bại'); setBusy(false); }
  }

  if (fatal) return <div className="space-y-2"><p className="text-sm text-red-500">{fatal}</p><Link href={mode === 'edit' ? `/contracts/${id}` : '/contracts'} className="text-sm text-blue-600 underline">Quay lại</Link></div>;
  if (!f || !kind) return <p className="text-sm text-slate-500">Đang tải…</p>;
  const step = stepIx < steps.length ? steps[stepIx] : 'review', last = stepIx === steps.length;
  const paymentUi = <PaymentEditor title="Phương thức thanh toán *" installments={f.installments} schedule={amounts?.schedule ?? []} max={MAX_INSTALLMENTS} onSet={setInst} onAdd={addInst} onDel={delInst} />;
  const num = (k: string, props: { min?: number; max?: number; step?: string } = {}) => <input className={inp} type="number" inputMode="decimal" {...props} value={f.content[k] ?? ''} onChange={e => setC(k, e.target.value)} />;
  const money = (k: string) => <input className={inp} inputMode="numeric" value={fmtNum(f.content[k] ?? '')} onChange={e => setC(k, e.target.value.replace(/\D/g, ''))} />;
  const txt = (k: string, max = 500) => <input className={inp} maxLength={max} value={f.content[k] ?? ''} onChange={e => setC(k, e.target.value)} />;
  const inWords = (k: string) => f.content[k] ? <span className="italic">Bằng chữ: {soTienBangChu(Number(f.content[k]))}</span> : null;
  const party = (who: 'A' | 'B') => { const ro = who === 'B' && !canEditPartyB(profile?.role ?? ''), p = who === 'A' ? f.partyA : f.partyB, set = who === 'A' ? setA : setB, t = (k: string, label: string, wide = false, max = 200) => <L t={label} wide={wide}><input className={inp} disabled={ro} maxLength={max} value={p[k] ?? ''} onChange={e => set(k, e.target.value)} /></L>;
    return (<Group title={who === 'A' ? 'Thông tin Bên A (khách hàng)' : 'Thông tin Bên B (doanh nghiệp)'}>
      {ro && <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 md:col-span-2"><Lock size={14} className="mt-0.5 shrink-0" />Thông tin Bên B lấy từ Cài đặt → Doanh nghiệp. Chỉ Quản trị viên hoặc Giám đốc được chỉnh sửa.</p>}
      {t('companyName', who === 'A' ? 'Tên đơn vị / cá nhân *' : 'Tên công ty *', true)}{t('taxCode', kind === 'seo' && who === 'A' ? 'Mã số thuế / CCCD *' : 'Mã số thuế *', false, 30)}{t('address', 'Địa chỉ *', true, 300)}
      <L t="Danh xưng"><select className={inp} disabled={ro} value={p.representativeTitle} onChange={e => set('representativeTitle', e.target.value)}><option>Ông</option><option>Bà</option></select></L>
      {t('representativeName', 'Người đại diện *', false, 100)}{t('representativePosition', 'Chức vụ *', false, 100)}
      {t(who === 'A' ? 'phone' : 'hotline', who === 'A' ? 'Số điện thoại *' : kind === 'tick' ? 'Số điện thoại' : 'Hotline *', false, 30)}{t('email', who === 'A' && kind === 'tick' ? 'Email' : 'Email *', false, 200)}
      {who === 'B' && <>{t('bankAccount', kind === 'tick' ? 'Số tài khoản *' : 'Số tài khoản', false, 50)}{t('bankName', kind === 'tick' ? 'Ngân hàng *' : 'Ngân hàng', false, 100)}{t('bankHolder', kind === 'tick' ? 'Chủ tài khoản *' : 'Chủ tài khoản', false, 100)}</>}</Group>); };
  const total = amounts?.total ?? 0;

  return (<div className="flex min-h-[calc(100dvh-5.5rem)] flex-col space-y-4"><div><h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">{mode === 'edit' ? 'Chỉnh sửa' : 'Tạo'} {KIND_LABEL[kind].toLowerCase()}</h1>
    {quoteCode && <p className="text-sm text-slate-500">Tạo từ báo giá <b>{quoteCode}</b> — khách hàng được khóa theo báo giá.</p>}</div>
    <Stepper labels={[...steps.map(x => STEP_LABEL[x]), 'Xem lại & lưu']} ix={stepIx} onGo={i => { setErr(null); setStepIx(i); }} />
    <div className="grid flex-1 content-start items-start gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]"><div className="min-w-0 space-y-4">

    {step === 'info' && <Group title="Thông tin hợp đồng">
      <L t="Khách hàng *" hint={locked ? 'Hợp đồng tạo từ báo giá không đổi được khách hàng.' : 'Chọn khách hàng để điền sẵn thông tin Bên A.'}>{locked ? <div className="flex h-10 items-center rounded-md border border-slate-200 bg-slate-50 px-3 text-sm text-slate-500">Khách hàng của báo giá</div> : <CustomerPicker value={f.customerId} onChange={pickCustomer} />}</L>
      <L t="Người liên hệ"><select className={inp} value={f.contactId} onChange={e => { const c = contacts.find(k => k.id === e.target.value); patch(x => ({ ...x, contactId: e.target.value, partyA: { ...x.partyA, representativeName: c?.name || x.partyA.representativeName, representativePosition: c?.position || x.partyA.representativePosition, email: x.partyA.email || c?.email || '' } })); }}><option value="">— Không chọn —</option>{contacts.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></L>
      <L t="Ngày ký *"><input className={inp} type="date" value={f.signDate} onChange={e => patch(x => ({ ...x, signDate: e.target.value }))} /></L>
      {kind === 'seo' && <L t="Nơi ký *"><input className={inp} maxLength={100} value={f.signPlace} onChange={e => patch(x => ({ ...x, signPlace: e.target.value }))} /></L>}
      <L t="Số hợp đồng *" wide hint="Tự sinh: ngày ký + chữ cái đầu tên người đại diện (không dấu) + mã loại + dãy số ngẫu nhiên. Có thể sửa tay; hệ thống chặn số trùng."><div className="flex gap-2"><input className={inp} maxLength={100} value={f.contractNumber} onChange={e => patch(x => ({ ...x, contractNumber: e.target.value, numberTouched: true }))} />
        <button type="button" className={`${btn} border border-slate-200`} onClick={() => patch(x => ({ ...x, numberTouched: false, numberReset: (x.numberReset ?? 0) + 1 }))}>Gợi ý lại</button></div></L></Group>}

    {step === 'party-a' && party('A')}
    {step === 'party-b' && party('B')}

    {step === 'content' && kind === 'web' && <Group title="Nội dung & giá trị">
      <L t="Tên miền *" wide><input className={inp} value={f.content.domainNote} onChange={e => setC('domainNote', e.target.value)} placeholder="Ví dụ: tenmien.vn (miễn phí năm đầu)" /></L><L t="Hosting *" wide>{txt('hostingNote')}</L><L t="Nội dung khác" wide>{txt('extraServicesNote', 1000)}</L>
      <L t="Bàn giao demo sau (ngày làm việc) *">{num('demoDays', { min: 1 })}</L><L t="Nghiệm thu trong (ngày làm việc) *">{num('acceptanceDays', { min: 1 })}</L>
      <L t="Giá trị hợp đồng (VND, đã gồm VAT) *" hint={inWords('contractValue') ?? undefined}>{money('contractValue')}</L><L t="VAT (%) *">{num('vatPercent', { min: 0, max: 100, step: '0.1' })}</L>
      {paymentUi}
      <L t="Ngày hiệu lực" hint="Để trống = ngày ký."><input className={inp} type="date" value={f.content.effectiveDate} onChange={e => setC('effectiveDate', e.target.value)} /></L><L t="Hạn thanh lý chậm nhất" hint="Để trống = ngày ký + 30 ngày."><input className={inp} type="date" value={f.content.liquidationDate} onChange={e => setC('liquidationDate', e.target.value)} /></L></Group>}
    {step === 'content' && kind === 'seo' && <Group title="Nội dung & giá trị">
      <L t="Phạm vi từ khóa / chủ đề *" wide><button type="button" onClick={() => setScopeOpen(true)} aria-label="Soạn phạm vi từ khóa / chủ đề" className="block min-h-[7rem] w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-left shadow-sm hover:border-blue-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100">
        {descHtml(f.content.keywordsScope) ? <><div className="doc-body doc-sm max-h-40 overflow-hidden" dangerouslySetInnerHTML={{ __html: descHtml(f.content.keywordsScope) }} /><span className="mt-1.5 block text-[11px] font-medium text-blue-600">Bấm để chỉnh sửa</span></> : <span className="text-sm font-normal text-slate-400">Bấm để soạn phạm vi từ khóa / chủ đề như trong Word (gạch đầu dòng, in đậm, màu sắc…)</span>}</button></L>
      <L t="Số lượng bài viết / landing page *">{txt('articleCount', 100)}</L><L t="Tần suất báo cáo">{txt('reportFrequency', 200)}</L><L t="Timeline triển khai *" wide>{txt('timeline')}</L><L t="Yêu cầu đặc biệt khác" wide>{txt('specialRequirements', 1000)}</L>
      <L t="Giá trị hợp đồng (VND) *" hint={inWords('contractValue') ?? undefined}>{money('contractValue')}</L>
      <L t="Thuế VAT"><select className={inp} value={f.content.vatIncluded} onChange={e => setC('vatIncluded', e.target.value)}><option value="included">Đã bao gồm VAT</option><option value="excluded">Chưa bao gồm VAT</option></select></L>
      {paymentUi}
      <L t="Lãi chậm thanh toán (%/ngày)">{num('lateInterestPercent', { min: 0, step: '0.01' })}</L><L t="Phản hồi nghiệm thu (ngày làm việc) *">{num('acceptanceDays', { min: 1 })}</L><L t="Số lần chỉnh sửa miễn phí">{num('freeRevisions', { min: 0 })}</L><L t="Thời hạn bảo mật (năm)">{num('confidentialityYears', { min: 0 })}</L>
      <L t="Ngày hiệu lực" hint="Để trống = ngày ký."><input className={inp} type="date" value={f.content.effectiveDate} onChange={e => setC('effectiveDate', e.target.value)} /></L></Group>}
    {step === 'content' && kind === 'tick' && <Group title="Nội dung & giá trị">
      <L t="Tên Fanpage cần lên Tích xanh *">{txt('fanpageName', 200)}</L><L t="Link Fanpage *"><input className={inp} maxLength={300} value={f.content.fanpageUrl} onChange={e => setC('fanpageUrl', e.target.value)} placeholder="facebook.com/tenfanpage" /></L>
      <L t="Chi phí dịch vụ (VND, chưa VAT) *" hint={inWords('serviceFee') ?? undefined}>{money('serviceFee')}</L><L t="VAT (%)" hint={`VAT: ${formatVnd(amounts?.vat ?? 0)} VNĐ — Tổng hợp đồng: ${formatVnd(total)} VNĐ`}>{num('vatPercent', { min: 0, max: 100, step: '0.1' })}</L>
      {paymentUi}
      <L t="Số dư tối thiểu thẻ Visa (VND)">{money('minCardBalance')}</L><L t="Số ngày Via cầm Fanpage">{num('viaDays', { min: 1 })}</L><L t="Bảo hành (tháng)">{num('warrantyMonths', { min: 1 })}</L><L t="Hiệu lực hợp đồng (tháng)">{num('validityMonths', { min: 1 })}</L><L t="Hoàn tiền trong (tuần)">{num('refundWeeks', { min: 1 })}</L>
      <L t="Thỏa thuận bổ sung" wide><textarea className={area} maxLength={2000} value={f.content.additionalAgreement} onChange={e => setC('additionalAgreement', e.target.value)} /></L></Group>}

    {step === 'features' && <Group title="Danh mục tính năng website">
      <div className="space-y-3 md:col-span-2">{f.features.map((x, i) => (<div key={x.id} className={`rounded-xl border p-3 transition-colors ${x.included ? 'border-blue-200 bg-blue-50/40' : 'border-slate-200 bg-white'}`}><label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={x.included} onChange={e => patch(s => ({ ...s, features: s.features.map((y, j) => (j === i ? { ...y, included: e.target.checked } : y)) }))} />{x.custom ? <input className={`${inp} h-8`} value={x.name} placeholder="Tên tính năng" onChange={e => patch(s => ({ ...s, features: s.features.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)) }))} /> : x.name}
        {x.custom && <button type="button" className="text-xs text-red-500" onClick={() => patch(s => ({ ...s, features: s.features.filter((_, j) => j !== i) }))}>Xóa</button>}</label>
        {x.included && <textarea className={`${area} mt-2 min-h-[56px]`} maxLength={1000} value={x.description} onChange={e => patch(s => ({ ...s, features: s.features.map((y, j) => (j === i ? { ...y, description: e.target.value } : y)) }))} />}</div>))}
        <button type="button" className={`${btn} w-fit border border-dashed border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100`} onClick={() => patch(s => ({ ...s, features: [...s.features, { id: `c-${Date.now()}`, name: '', description: '', included: true, custom: true }] }))}>+ Thêm tính năng tuỳ chỉnh</button></div></Group>}

    {last && <Group title="Xem lại">
      <dl className="grid gap-3 md:col-span-2 md:grid-cols-2"><Tile k="Loại hợp đồng">{KIND_LABEL[kind]}</Tile><Tile k="Số hợp đồng">{f.contractNumber}</Tile>
        <Tile k="Bên A (khách hàng)">{f.partyA.companyName} — {f.partyA.representativeName}</Tile><Tile k="Bên B (công ty)">{f.partyB.companyName} — {f.partyB.representativeName}</Tile>
        <Tile k="Tổng giá trị"><span className="text-base font-bold text-blue-700">{formatVnd(total)} VNĐ</span></Tile>
        {amounts && <Tile k="Thanh toán">{kind !== 'seo' && amounts.vat !== undefined ? `VAT ${formatVnd(amounts.vat)} · ` : ''}{amounts.schedule.length === 1 ? `100% · ${formatVnd(amounts.schedule[0].amount)} VNĐ` : amounts.schedule.map(r => `Đợt ${r.index} (${r.percent}%) ${formatVnd(r.amount)}`).join(' · ')}</Tile>}</dl>
      <p className="rounded-xl border border-blue-100 bg-blue-50/60 p-3 text-xs text-blue-800 md:col-span-2">Sau khi lưu, hợp đồng ở trạng thái dự thảo. Bạn có thể xem PDF, gửi duyệt và gửi cho khách hàng ký ở trang chi tiết.</p></Group>}

    </div>
    <SideSummary rows={[['Loại hợp đồng', KIND_LABEL[kind]], ['Số hợp đồng', f.contractNumber], ['Bên A', f.partyA.companyName], ['Người đại diện Bên A', f.partyA.representativeName], ['Bên B', f.partyB.companyName]]} total={total} schedule={amounts?.schedule ?? []} /></div>
    <ActionBar ix={stepIx} total={steps.length + 1} backLabel={stepIx === 0 ? 'Hủy' : 'Quay lại'} onBack={() => (stepIx === 0 ? router.back() : (setErr(null), setStepIx(i => i - 1)))} final={last} busy={busy} onNext={last ? save : next} nextLabel={last ? (busy ? 'Đang lưu…' : mode === 'edit' ? 'Lưu thay đổi' : 'Tạo hợp đồng') : 'Tiếp tục'} />
    {scopeOpen && <DescriptionModal heading="Phạm vi" title="từ khóa / chủ đề" initial={f.content.keywordsScope} max={SCOPE_MAX_HTML} onClose={() => setScopeOpen(false)} onSave={h => setC('keywordsScope', h)} placeholder="Nhập danh mục từ khóa / nhóm chủ đề: mỗi ý một dòng, dùng gạch đầu dòng, in đậm… giống Word. Hợp đồng PDF hiển thị đúng như bạn soạn." />}
  </div>);
}
