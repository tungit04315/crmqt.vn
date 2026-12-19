'use client';
import { notify } from '@/components/ui/notify';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { getCustomer } from '@/lib/customers';
import { listContacts } from '@/lib/contacts';
import { condMiddle, MAX_INSTALLMENTS, seoSchedule } from '@/lib/contract-doc/payment';
import { formatVnd } from '@/lib/contract-doc/tick-model';
import { soTienBangChu } from '@/lib/contract-doc/words';
import { initialsOf, suggestContractNumber } from '@/lib/contract-doc/model';
import { parseCustomContract, type ContractTemplate, type CustomDoc, type StoredTemplate, type TplField } from '@/lib/contract-template/core';
import CustomerPicker from '@/components/opportunities/CustomerPicker';
import { area, fmtNum, inp, L, newRequestId } from '@/components/ui/form';
import { ActionBar, Group, PaymentEditor, SideSummary } from './WizardKit';
import type { Contact } from '@/types/lead';
import type { ContractDetail } from '@/types/contract';
import { btn, errMsg } from './ui';
import { canEditPartyB } from '@/lib/contract-core';
import { Lock } from 'lucide-react';

type Dict = Record<string, string>;
interface Inst { percent: string; condition: string }
const today = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const str = (v: unknown) => (v === undefined || v === null ? '' : String(v));
const dict = (o: object | undefined): Dict => Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [k, str(v)]));
const EMPTY_A: Dict = { companyName: '', taxCode: '', representativeTitle: 'Ông', representativeName: '', representativePosition: '', address: '', phone: '', email: '' };
const EMPTY_B: Dict = { companyName: '', taxCode: '', address: '', hotline: '', email: '', bankAccount: '', bankName: '', bankHolder: '', representativeTitle: 'Ông', representativeName: '', representativePosition: '' };
interface F { customerId: string; contactId: string; contractNumber: string; numberTouched: boolean; numberReset: number; signDate: string; signPlace: string; partyA: Dict; partyB: Dict; values: Dict; installments: Inst[] }

/** Tạo / sửa hợp đồng từ mẫu tùy chỉnh. Dùng CÙNG hàm parseCustomContract với máy chủ (máy chủ luôn kiểm tra lại). */
export default function CustomContractForm({ mode, templateId, quotationId }: { mode: 'create' | 'edit'; templateId?: string; quotationId?: string }) {
  const { id } = useParams<{ id: string }>(); const router = useRouter(); const { profile } = useAuth(); const requestId = useRef(newRequestId());
  const [tpl, setTpl] = useState<ContractTemplate | null>(null); const [ref, setRef] = useState({ id: '', version: 1 }); const [f, setF] = useState<F | null>(null); const [version, setVersion] = useState(0);
  const [contacts, setContacts] = useState<Contact[]>([]); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null); const [fatal, setFatal] = useState<string | null>(null);
  const [locked, setLocked] = useState(false); const [quoteCode, setQuoteCode] = useState('');
  const patch = (fn: (x: F) => F) => setF(x => (x ? fn(x) : x));

  useEffect(() => {
    const base = (t: ContractTemplate, partyB: Dict): F => ({ customerId: '', contactId: '', contractNumber: '', numberTouched: false, numberReset: 0, signDate: today(), signPlace: '', partyA: { ...EMPTY_A }, partyB: { ...EMPTY_B, ...partyB },
      values: Object.fromEntries(t.fields.map(x => [x.key, x.defaultValue])), installments: t.payment.installments.map(x => ({ percent: String(x.percent), condition: x.condition })) });
    if (mode === 'edit') {
      api<ContractDetail>(`/api/contracts/${id}`).then(d => {
        const doc = d.doc as CustomDoc | null;
        if (!doc || doc.kind !== 'custom' || !d.can.edit) { setFatal(doc?.kind === 'custom' ? 'Chỉ chỉnh sửa trực tiếp được hợp đồng ở trạng thái dự thảo và khi bạn có quyền.' : 'Hợp đồng này không tạo từ mẫu tùy chỉnh.'); return; }
        const b = base(doc.template, {});
        setTpl(doc.template); setRef({ id: doc.templateId, version: doc.templateVersion }); setVersion(d.contract.version); setLocked(!!d.contract.quotationId);
        setF({ ...b, customerId: d.contract.customerId, contactId: d.contract.contactId ?? '', contractNumber: doc.contractNumber, numberTouched: true, signDate: doc.signDate, signPlace: doc.signPlace ?? '', partyA: { ...EMPTY_A, ...dict(doc.partyA) }, partyB: { ...EMPTY_B, ...dict(doc.partyB) },
          values: { ...b.values, ...dict(doc.values) }, installments: (doc.installments ?? doc.template.payment.installments).map(x => ({ percent: String(x.percent), condition: x.condition })) });
      }).catch(e => setFatal(errMsg(e, 'Không tải được hợp đồng.')));
      return;
    }
    if (!templateId) return;
    Promise.all([api<{ template: StoredTemplate }>(`/api/contract-templates/${templateId}`), api<{ partyB: Dict }>('/api/contracts/defaults'),
      quotationId ? api<{ quotation: { status: string; code: string; customerId: string; contactId: string | null; grandTotal: number } }>(`/api/quotations/${quotationId}`) : Promise.resolve(null)]).then(([t, d, q]) => {
      if (t.template.status === 'archived') { setFatal('Mẫu hợp đồng này đã ngừng sử dụng.'); return; }
      if (q && q.quotation.status !== 'accepted') { setFatal('Chỉ tạo được hợp đồng từ báo giá ở trạng thái “Khách chấp nhận”.'); return; }
      const next = base(t.template, dict(d.partyB)); setTpl(t.template); setRef({ id: t.template.id, version: t.template.version });
      if (q) { setLocked(true); setQuoteCode(q.quotation.code); next.customerId = q.quotation.customerId; next.contactId = q.quotation.contactId ?? ''; next.values[t.template.valueKey] = String(q.quotation.grandTotal || ''); }
      setF(next);
    }).catch(e => setFatal(errMsg(e, 'Không tải được dữ liệu ban đầu.')));
  }, [mode, id, templateId, quotationId]);
  useEffect(() => { if (f?.customerId && profile) listContacts(f.customerId, profile.organizationId).then(setContacts).catch(() => setContacts([])); else setContacts([]); }, [f?.customerId, profile]);

  // Số hợp đồng: gợi ý tại máy rồi hỏi máy chủ số kế tiếp (không trùng) cho tới khi người dùng sửa tay.
  const sugKey = tpl && f && !f.numberTouched ? `${f.signDate}|${f.partyA.representativeName}|${f.numberReset}` : '';
  useEffect(() => {
    if (!sugKey || !tpl || !ref.id) return; const [date, rep] = sugKey.split('|'); let live = true;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date), local = m ? `${m[3]}${m[2]}${m[1].slice(2)}${initialsOf(rep) || 'KH'}/${tpl.code}/....` : '';
    if (local) patch(x => (x.numberTouched ? x : { ...x, contractNumber: local }));
    if (!local) return;
    const t = setTimeout(() => { api<{ number: string }>(`/api/contracts/next-number?kind=custom&templateId=${encodeURIComponent(ref.id)}&signDate=${encodeURIComponent(date)}&rep=${encodeURIComponent(rep)}`).then(r => { if (live && r.number) patch(x => (x.numberTouched ? x : { ...x, contractNumber: r.number })); }).catch(() => undefined); }, 400);
    return () => { live = false; clearTimeout(t); };
  }, [sugKey]); // eslint-disable-line react-hooks/exhaustive-deps
  void suggestContractNumber;

  const payload = (x: F) => ({ contractNumber: x.contractNumber, signDate: x.signDate, signPlace: x.signPlace, partyA: x.partyA, partyB: x.partyB, values: x.values, installments: x.installments });
  const parsed = useMemo(() => (tpl && f ? parseCustomContract(tpl, ref, payload(f)) : null), [tpl, f, ref]);
  const schedule = useMemo(() => {
    if (!tpl || !f || !tpl.payment.enabled) return [];
    return seoSchedule(Number(String(f.values[tpl.valueKey] ?? '').replace(/\D/g, '')) || 0, f.installments.map(x => ({ percent: Number(x.percent.replace(',', '.')) || 0, condition: x.condition })));
  }, [tpl, f]);

  async function pickCustomer(cid: string) {
    patch(x => ({ ...x, customerId: cid, contactId: '' })); if (!profile) return;
    const c = await getCustomer(cid, profile.organizationId).catch(() => null); if (!c) return;
    patch(x => ({ ...x, partyA: { ...x.partyA, companyName: c.companyName || c.name, taxCode: c.taxCode, address: [c.address, c.district, c.province].filter(Boolean).join(', '), phone: c.phone, email: c.email, representativeName: x.partyA.representativeName || c.representative } }));
  }
  const setA = (k: string, v: string) => patch(x => ({ ...x, partyA: { ...x.partyA, [k]: v } }));
  const setB = (k: string, v: string) => patch(x => ({ ...x, partyB: { ...x.partyB, [k]: v } }));
  const setV = (k: string, v: string) => patch(x => ({ ...x, values: { ...x.values, [k]: v } }));
  const setInst = (i: number, p: Partial<Inst>) => patch(x => ({ ...x, installments: x.installments.map((r, k) => (k === i ? { ...r, ...p } : r)) }));
  const addInst = () => patch(x => {
    const list = x.installments; if (list.length >= MAX_INSTALLMENTS) return x;
    const used = list.slice(0, -1).reduce((s, r) => s + (Number(r.percent.replace(',', '.')) || 0), 0), half = Math.floor(Math.max(0, 100 - used) / 2), prev = list[list.length - 1];
    return { ...x, installments: [...list.slice(0, -1), { percent: String(half), condition: list.length > 1 ? condMiddle(list.length) : prev.condition }, { percent: '', condition: prev.condition }] };
  });
  const delInst = (i: number) => patch(x => ({ ...x, installments: x.installments.length > 1 ? x.installments.filter((_, k) => k !== i) : x.installments }));

  const warn = (m: string) => { setErr(m); notify.warning(m, 'Vui lòng kiểm tra lại', 3000); };
  async function save() {
    if (busy || !f || !tpl) return; if (!f.customerId) { warn('Vui lòng chọn khách hàng.'); return; }
    if (!parsed?.ok) { warn(parsed ? parsed.error : 'Dữ liệu chưa hợp lệ.'); return; } setBusy(true); setErr(null);
    try {
      const doc = payload(f);
      if (mode === 'edit') { await api(`/api/contracts/${id}`, { method: 'PATCH', json: { doc, version } }); notify.success('Đã cập nhật hợp đồng.'); router.push(`/contracts/${id}`); }
      else { const r = await api<{ id: string }>('/api/contracts', { method: 'POST', json: { docKind: 'custom', templateId: ref.id, doc, customerId: f.customerId, contactId: f.contactId || null, quotationId: quotationId || undefined, requestId: requestId.current } }); notify.success('Đã tạo hợp đồng.'); router.push(`/contracts/${r.id}`); }
    } catch (x) { const m = errMsg(x); setErr(m); notify.error(m, 'Lưu hợp đồng thất bại'); setBusy(false); }
  }

  if (fatal) return <div className="space-y-2"><p className="text-sm text-red-500">{fatal}</p><Link href={mode === 'edit' ? `/contracts/${id}` : '/contracts'} className="text-sm text-blue-600 underline">Quay lại</Link></div>;
  if (!f || !tpl) return <p className="text-sm text-slate-500">Đang tải…</p>;
  const field = (x: TplField) => {
    const v = f.values[x.key] ?? '', label = `${x.label}${x.required ? ' *' : ''}`, wide = x.type === 'textarea', hint = x.type === 'money' && v ? `Bằng chữ: ${soTienBangChu(Number(v))}` : x.hint || undefined;
    return <L key={x.key} t={label} wide={wide} hint={hint}>{x.type === 'textarea' ? <textarea className={area} maxLength={3000} value={v} onChange={e => setV(x.key, e.target.value)} />
      : x.type === 'select' ? <select className={inp} value={v} onChange={e => setV(x.key, e.target.value)}><option value="">— Chọn —</option>{x.options.map(o => <option key={o}>{o}</option>)}</select>
      : x.type === 'date' ? <input className={inp} type="date" value={v} onChange={e => setV(x.key, e.target.value)} />
      : x.type === 'money' ? <input className={inp} inputMode="numeric" value={fmtNum(v)} onChange={e => setV(x.key, e.target.value.replace(/\D/g, ''))} />
      : x.type === 'number' || x.type === 'percent' ? <input className={inp} type="number" inputMode="decimal" step="any" min={0} max={x.type === 'percent' ? 100 : undefined} value={v} onChange={e => setV(x.key, e.target.value)} />
      : <input className={inp} maxLength={300} value={v} onChange={e => setV(x.key, e.target.value)} />}</L>;
  };
  const party = (who: 'A' | 'B') => { const ro = who === 'B' && !canEditPartyB(profile?.role ?? ''), p = who === 'A' ? f.partyA : f.partyB, set = who === 'A' ? setA : setB, t = (k: string, label: string, wide = false, max = 200) => <L t={label} wide={wide}><input className={inp} disabled={ro} maxLength={max} value={p[k] ?? ''} onChange={e => set(k, e.target.value)} /></L>;
    return (<Group title={who === 'A' ? 'Thông tin Bên A (khách hàng)' : 'Thông tin Bên B (doanh nghiệp)'}>
      {ro && <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 md:col-span-2"><Lock size={14} className="mt-0.5 shrink-0" />Thông tin Bên B lấy từ Cài đặt → Doanh nghiệp. Chỉ Quản trị viên hoặc Giám đốc được chỉnh sửa.</p>}
      {t('companyName', 'Tên đơn vị / cá nhân *', true)}{t('taxCode', 'Mã số thuế / CCCD *', false, 30)}{t('address', 'Địa chỉ *', true, 300)}
      <L t="Danh xưng"><select className={inp} disabled={ro} value={p.representativeTitle} onChange={e => set('representativeTitle', e.target.value)}><option>Ông</option><option>Bà</option></select></L>
      {t('representativeName', 'Người đại diện *', false, 100)}{t('representativePosition', 'Chức vụ *', false, 100)}{t(who === 'A' ? 'phone' : 'hotline', who === 'A' ? 'Số điện thoại *' : 'Số điện thoại', false, 30)}{t('email', 'Email', false, 200)}
      {who === 'B' && <>{t('bankAccount', 'Số tài khoản', false, 50)}{t('bankName', 'Ngân hàng', false, 100)}{t('bankHolder', 'Chủ tài khoản', false, 100)}</>}</Group>); };

  return (<div className="flex min-h-[calc(100dvh-5.5rem)] flex-col space-y-4"><div><h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">{mode === 'edit' ? 'Chỉnh sửa' : 'Tạo'} {tpl.name.toLowerCase()}</h1>
    {quoteCode && <p className="text-sm text-slate-500">Tạo từ báo giá <b>{quoteCode}</b> — khách hàng được khóa theo báo giá.</p>}</div>
    <div className="grid flex-1 content-start items-start gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]"><div className="min-w-0 space-y-4">
    <Group title="Thông tin hợp đồng">
      <L t="Khách hàng *" hint={locked ? 'Hợp đồng tạo từ báo giá không đổi được khách hàng.' : 'Chọn khách hàng để điền sẵn thông tin Bên A.'}>{locked ? <div className="flex h-10 items-center rounded-md border border-slate-200 bg-slate-50 px-3 text-sm text-slate-500">Khách hàng của báo giá</div> : <CustomerPicker value={f.customerId} onChange={pickCustomer} />}</L>
      <L t="Người liên hệ"><select className={inp} value={f.contactId} onChange={e => { const c = contacts.find(k => k.id === e.target.value); patch(x => ({ ...x, contactId: e.target.value, partyA: { ...x.partyA, representativeName: c?.name || x.partyA.representativeName, representativePosition: c?.position || x.partyA.representativePosition, email: x.partyA.email || c?.email || '' } })); }}><option value="">— Không chọn —</option>{contacts.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></L>
      <L t="Ngày ký *"><input className={inp} type="date" value={f.signDate} onChange={e => patch(x => ({ ...x, signDate: e.target.value }))} /></L>
      <L t="Nơi ký"><input className={inp} maxLength={100} value={f.signPlace} onChange={e => patch(x => ({ ...x, signPlace: e.target.value }))} /></L>
      <L t="Số hợp đồng *" wide hint="Tự sinh theo ngày ký + chữ cái đầu tên người đại diện + mã loại. Có thể sửa tay; hệ thống chặn số trùng."><div className="flex gap-2"><input className={inp} maxLength={100} value={f.contractNumber} onChange={e => patch(x => ({ ...x, contractNumber: e.target.value, numberTouched: true }))} />
        <button type="button" className={`${btn} border border-slate-200`} onClick={() => patch(x => ({ ...x, numberTouched: false, numberReset: x.numberReset + 1 }))}>Gợi ý lại</button></div></L></Group>
    {party('A')}{party('B')}
    {tpl.fields.length > 0 && <Group title="Nội dung & giá trị">{tpl.fields.map(field)}</Group>}
    {tpl.payment.enabled && <Group title="Phương thức thanh toán"><PaymentEditor title="Các đợt thanh toán *" installments={f.installments} schedule={schedule} max={MAX_INSTALLMENTS} onSet={setInst} onAdd={addInst} onDel={delInst} /></Group>}
    <p className="rounded-xl border border-blue-100 bg-blue-50/60 p-3 text-xs text-blue-800">Sau khi lưu, hợp đồng ở trạng thái dự thảo. Bạn có thể xem PDF, gửi duyệt và gửi khách hàng ký ở trang chi tiết.</p>
    </div>
    <SideSummary rows={[['Mẫu hợp đồng', tpl.name], ['Số hợp đồng', f.contractNumber], ['Bên A', f.partyA.companyName], ['Bên B', f.partyB.companyName]]} total={Number(String(f.values[tpl.valueKey] ?? '').replace(/\D/g, '')) || 0} schedule={schedule} /></div>
    <ActionBar ix={0} total={1} backLabel="Hủy" onBack={() => router.back()} final busy={busy} onNext={save} nextLabel={busy ? 'Đang lưu…' : mode === 'edit' ? 'Lưu thay đổi' : 'Tạo hợp đồng'} />
  </div>);
}
