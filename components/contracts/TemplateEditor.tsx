'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, Eye, Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { notify } from '@/components/ui/notify';
import { Alert, area, inp, L } from '@/components/ui/form';
import { MAX_INSTALLMENTS } from '@/lib/contract-doc/payment';
import { availableVars, FIELD_TYPE_LABEL, parseTemplate, VAR_LABEL, type ContractTemplate, type FieldType, type StoredTemplate, type TplField, type TplSection } from '@/lib/contract-template/core';
import ContractPdfPreview from './ContractPdfPreview';
import TemplateHistory from './TemplateHistory';
import { btn, errMsg } from './ui';

const blank = (): ContractTemplate => ({ name: '', code: '', docTitle: '', description: '', preamble: 'Căn cứ Bộ luật Dân sự số 91/2015/QH13 do Quốc hội nước CHXHCN Việt Nam thông qua ngày 24/11/2015;\nCăn cứ Luật Thương mại số 36/2005/QH11 do Quốc hội nước CHXHCN Việt Nam thông qua ngày 14/06/2005;\nCăn cứ vào nhu cầu và khả năng của hai Bên.',
  intro: 'Hai bên thống nhất ký kết hợp đồng với các điều khoản sau:', valueKey: 'gia_tri_hd', endKey: '',
  fields: [{ key: 'gia_tri_hd', label: 'Giá trị hợp đồng (VND)', type: 'money', required: true, options: [], defaultValue: '', hint: '' }],
  payment: { enabled: true, installments: [{ percent: 50, condition: 'ngay sau khi ký Hợp đồng' }, { percent: 50, condition: 'sau khi nghiệm thu' }] },
  sections: [{ title: 'ĐIỀU 1. NỘI DUNG HỢP ĐỒNG', body: '1. Bên B cung cấp cho Bên A dịch vụ … theo yêu cầu của Bên A.\n2. Giá trị hợp đồng: {{gia_tri}} VNĐ (bằng chữ: {{gia_tri_chu}}).', appendix: false },
    { title: 'ĐIỀU 2. THANH TOÁN', body: 'Phương thức thanh toán:\n{{lich_thanh_toan}}', appendix: false }] });
const emptyField = (): TplField => ({ key: '', label: '', type: 'text', required: true, options: [], defaultValue: '', hint: '' });
const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^(\d)/, 'f_$1').slice(0, 30);
const move = <T,>(a: T[], i: number, d: number) => { const j = i + d; if (j < 0 || j >= a.length) return a; const b = [...a]; [b[i], b[j]] = [b[j], b[i]]; return b; };

/** Trình soạn mẫu hợp đồng (chỉ Giám đốc / Quản trị viên). Kiểm tra bằng CÙNG parseTemplate với máy chủ. */
export default function TemplateEditor({ mode }: { mode: 'create' | 'edit' }) {
  const { id } = useParams<{ id: string }>(); const router = useRouter();
  const [t, setT] = useState<ContractTemplate | null>(mode === 'create' ? blank() : null); const [version, setVersion] = useState<number | undefined>(); const [status, setStatus] = useState('active');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null); const [fatal, setFatal] = useState<string | null>(null); const [preview, setPreview] = useState(false);
  const focused = useRef<{ si: number } | null>(null); const bodyRefs = useRef<(HTMLTextAreaElement | null)[]>([]);
  useEffect(() => { if (mode === 'edit') api<{ template: StoredTemplate; can: { manage: boolean } }>(`/api/contract-templates/${id}`).then(r => { if (!r.can.manage) { setFatal('Chỉ Giám đốc hoặc Quản trị viên mới được sửa mẫu.'); return; } const { id: _i, version: v, status: s, updatedAt: _u, updatedByName: _n, ...rest } = r.template; setT(rest); setVersion(v); setStatus(s); }).catch(e => setFatal(errMsg(e, 'Không tải được mẫu.'))); }, [mode, id]);
  const check = useMemo(() => (t ? parseTemplate(t) : null), [t]);
  const vars = useMemo(() => (t ? availableVars(t.fields.filter(f => f.key)) : []), [t]);
  if (fatal) return <div className="space-y-2"><p className="text-sm text-red-500">{fatal}</p><Link href="/settings/contract-templates" className="text-sm text-blue-600 underline">Quay lại</Link></div>;
  if (!t) return <p className="text-sm text-slate-500">Đang tải…</p>;
  const set = (p: Partial<ContractTemplate>) => setT(x => (x ? { ...x, ...p } : x));
  const setField = (i: number, p: Partial<TplField>) => set({ fields: t.fields.map((f, k) => (k === i ? { ...f, ...p } : f)) });
  const setSec = (i: number, p: Partial<TplSection>) => set({ sections: t.sections.map((s, k) => (k === i ? { ...s, ...p } : s)) });
  const insertVar = (v: string) => { const si = focused.current?.si ?? 0, el = bodyRefs.current[si]; if (!el) return; const a = el.selectionStart ?? el.value.length, b = el.selectionEnd ?? a, text = `{{${v}}}`; setSec(si, { body: el.value.slice(0, a) + text + el.value.slice(b) }); requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + text.length, a + text.length); }); };
  async function save() {
    if (busy) return; if (check && !check.ok) { setErr(check.error); return; } setBusy(true); setErr(null);
    try { if (mode === 'edit') { await api(`/api/contract-templates/${id}`, { method: 'PUT', json: { template: t, version } }); notify.success('Đã lưu mẫu hợp đồng.'); router.push('/settings/contract-templates'); }
      else { await api('/api/contract-templates', { method: 'POST', json: { template: t } }); notify.success('Đã tạo mẫu hợp đồng.'); router.push('/settings/contract-templates'); } }
    catch (e) { const m = errMsg(e); setErr(m); notify.error(m, 'Lưu mẫu thất bại'); setBusy(false); }
  }
  const sec = 'rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3';
  return (<div className="space-y-4"><div><h1 className="text-2xl font-bold text-slate-900">{mode === 'edit' ? 'Sửa mẫu hợp đồng' : 'Tạo mẫu hợp đồng'}</h1>
    <p className="text-sm text-slate-500">Hợp đồng đã tạo giữ nguyên nội dung mẫu lúc tạo; sửa mẫu chỉ ảnh hưởng hợp đồng tạo sau này.{status === 'archived' && <b className="text-amber-600"> Mẫu đang ngừng sử dụng.</b>}</p></div>

    <section className={sec}><h2 className="font-semibold text-slate-900">1. Thông tin chung</h2><div className="grid gap-3 md:grid-cols-2">
      <L t="Tên mẫu *"><input className={inp} maxLength={100} value={t.name} placeholder="Ví dụ: Hợp đồng thiết kế logo" onChange={e => set({ name: e.target.value })} /></L>
      <L t="Mã loại (dùng trong số hợp đồng) *" hint="Chữ in hoa, số, gạch ngang. Ví dụ HĐDV-LOGO."><input className={inp} maxLength={20} value={t.code} onChange={e => set({ code: e.target.value.toUpperCase() })} /></L>
      <L t="Tiêu đề in trên hợp đồng *" wide><input className={inp} maxLength={150} value={t.docTitle} placeholder="HỢP ĐỒNG DỊCH VỤ THIẾT KẾ LOGO" onChange={e => set({ docTitle: e.target.value })} /></L>
      <L t="Mô tả ngắn (hiện ở trang chọn loại hợp đồng)" wide><input className={inp} maxLength={300} value={t.description} onChange={e => set({ description: e.target.value })} /></L>
      <L t="Các dòng “Căn cứ…” (mỗi dòng một đoạn)" wide><textarea className={area} maxLength={3000} value={t.preamble} onChange={e => set({ preamble: e.target.value })} /></L>
      <L t="Câu dẫn trước các Điều" wide><input className={inp} maxLength={300} value={t.intro} onChange={e => set({ intro: e.target.value })} /></L></div></section>

    <section className={sec}><div className="flex items-center justify-between"><h2 className="font-semibold text-slate-900">2. Trường nhập liệu</h2>
      <button type="button" className={`${btn} border border-blue-200 text-blue-700`} disabled={t.fields.length >= 40} onClick={() => set({ fields: [...t.fields, emptyField()] })}><Plus size={14} /> Thêm trường</button></div>
      <p className="text-xs text-slate-500">Mỗi trường là một ô nhân viên phải điền khi tạo hợp đồng. Mã trường dùng để chèn vào điều khoản dạng <code>{'{{ma_truong}}'}</code>. Trường tiền tự có thêm biến bằng chữ <code>{'{{ma_truong_chu}}'}</code>.</p>
      {t.fields.map((f, i) => <div key={i} className="grid grid-cols-12 items-end gap-2 rounded-lg border border-slate-200 p-2">
        <div className="col-span-12 md:col-span-3"><span className="text-xs text-slate-500">Nhãn hiển thị</span><input className={inp} maxLength={100} value={f.label} onChange={e => setField(i, { label: e.target.value, ...(f.key && f.key !== slug(f.label) && t.fields[i].key === slug(t.fields[i].label) ? {} : !f.key || f.key === slug(f.label) ? { key: slug(e.target.value) } : {}) })} /></div>
        <div className="col-span-6 md:col-span-2"><span className="text-xs text-slate-500">Mã trường</span><input className={inp} maxLength={30} value={f.key} onChange={e => setField(i, { key: e.target.value.toLowerCase() })} /></div>
        <div className="col-span-6 md:col-span-2"><span className="text-xs text-slate-500">Kiểu</span><select className={inp} value={f.type} onChange={e => setField(i, { type: e.target.value as FieldType })}>{(Object.entries(FIELD_TYPE_LABEL) as [FieldType, string][]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div className="col-span-8 md:col-span-3"><span className="text-xs text-slate-500">{f.type === 'select' ? 'Các lựa chọn (cách nhau bằng dấu ;)' : 'Giá trị mặc định'}</span>
          {f.type === 'select' ? <input className={inp} value={f.options.join('; ')} onChange={e => setField(i, { options: e.target.value.split(';').map(x => x.trim()).filter(Boolean) })} /> : <input className={inp} maxLength={500} value={f.defaultValue} onChange={e => setField(i, { defaultValue: e.target.value })} />}</div>
        <label className="col-span-4 flex items-center gap-1 pb-2 text-xs md:col-span-1"><input type="checkbox" checked={f.required} onChange={e => setField(i, { required: e.target.checked })} />Bắt buộc</label>
        <div className="col-span-12 flex justify-end gap-1 md:col-span-1"><button type="button" aria-label="Lên" onClick={() => set({ fields: move(t.fields, i, -1) })} className="rounded p-1.5 hover:bg-slate-100"><ArrowUp size={14} /></button><button type="button" aria-label="Xuống" onClick={() => set({ fields: move(t.fields, i, 1) })} className="rounded p-1.5 hover:bg-slate-100"><ArrowDown size={14} /></button>
          <button type="button" aria-label="Xóa trường" onClick={() => set({ fields: t.fields.filter((_, k) => k !== i), ...(t.valueKey === f.key ? { valueKey: '' } : {}), ...(t.endKey === f.key ? { endKey: '' } : {}) })} className="rounded p-1.5 text-red-600 hover:bg-red-50"><Trash2 size={14} /></button></div></div>)}
      <div className="grid gap-3 md:grid-cols-2">
        <L t="Trường là GIÁ TRỊ HỢP ĐỒNG *" hint="Dùng cho công nợ, hoa hồng, báo cáo. Phải là trường kiểu Số tiền."><select className={inp} value={t.valueKey} onChange={e => set({ valueKey: e.target.value })}><option value="">— Chọn —</option>{t.fields.filter(f => f.type === 'money' && f.key).map(f => <option key={f.key} value={f.key}>{f.label} ({f.key})</option>)}</select></L>
        <L t="Trường là NGÀY KẾT THÚC (tùy chọn)" hint="Không chọn = ngày ký + 12 tháng."><select className={inp} value={t.endKey} onChange={e => set({ endKey: e.target.value })}><option value="">— Không —</option>{t.fields.filter(f => f.type === 'date' && f.key).map(f => <option key={f.key} value={f.key}>{f.label} ({f.key})</option>)}</select></L></div></section>

    <section className={sec}><h2 className="font-semibold text-slate-900">3. Thanh toán theo đợt</h2>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={t.payment.enabled} onChange={e => set({ payment: { ...t.payment, enabled: e.target.checked } })} />Có chia đợt thanh toán (biến <code>{'{{lich_thanh_toan}}'}</code>)</label>
      {t.payment.enabled && <div className="space-y-2"><p className="text-xs text-slate-500">Đây là lịch mặc định; nhân viên vẫn chỉnh được khi tạo hợp đồng. Đợt cuối tự lấy phần còn lại.</p>
        {t.payment.installments.map((r, i) => { const last = i === t.payment.installments.length - 1, up = (p: Partial<typeof r>) => set({ payment: { ...t.payment, installments: t.payment.installments.map((x, k) => (k === i ? { ...x, ...p } : x)) } });
          return <div key={i} className="grid grid-cols-12 items-center gap-2"><span className="col-span-3 text-xs font-semibold text-slate-600 md:col-span-1">Đợt {i + 1}</span>
            <input className={`${inp} col-span-3 md:col-span-2`} type="number" min={0} max={100} disabled={last} value={last ? '' : r.percent} placeholder={last ? 'còn lại' : '%'} onChange={e => up({ percent: Number(e.target.value) })} />
            <input className={`${inp} col-span-5 md:col-span-8`} maxLength={300} value={r.condition} onChange={e => up({ condition: e.target.value })} />
            <button type="button" aria-label="Xóa đợt" disabled={t.payment.installments.length < 2} onClick={() => set({ payment: { ...t.payment, installments: t.payment.installments.filter((_, k) => k !== i) } })} className="col-span-1 rounded p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-30"><Trash2 size={14} /></button></div>; })}
        <button type="button" className={`${btn} border border-blue-200 text-blue-700`} disabled={t.payment.installments.length >= MAX_INSTALLMENTS} onClick={() => { const l = t.payment.installments; set({ payment: { ...t.payment, installments: [...l.slice(0, -1), { percent: 30, condition: `sau khi bàn giao giai đoạn ${l.length}` }, l[l.length - 1]] } }); }}><Plus size={14} /> Thêm đợt</button></div>}</section>

    <section className={sec}><div className="flex items-center justify-between"><h2 className="font-semibold text-slate-900">4. Điều khoản & Phụ lục</h2>
      <button type="button" className={`${btn} border border-blue-200 text-blue-700`} disabled={t.sections.length >= 60} onClick={() => set({ sections: [...t.sections, { title: `ĐIỀU ${t.sections.filter(s => !s.appendix).length + 1}. `, body: '', appendix: false }] })}><Plus size={14} /> Thêm Điều</button></div>
      <details className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600"><summary className="cursor-pointer font-medium">Cách viết nội dung & chèn biến</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5"><li>Mỗi dòng là một đoạn. Bắt đầu dòng bằng <code>1.</code> (đánh số), <code>a.</code> (chữ cái), <code>- </code> (gạch đầu dòng) hoặc <code>## </code> (tiêu đề nhỏ in đậm).</li>
          <li>Chèn biến bằng cách bấm nút bên dưới (chèn vào Điều đang chọn) hoặc gõ <code>{'{{ten_bien}}'}</code>. Biến chưa có dữ liệu hiện “………” trên PDF.</li>
          <li>Đặt <code>{'{{lich_thanh_toan}}'}</code> trên một dòng riêng để tự sinh các đợt thanh toán.</li><li>Phụ lục được in ở trang mới, sau phần chữ ký.</li></ul></details>
      <div className="flex flex-wrap gap-1">{vars.map(v => <button key={v} type="button" title={VAR_LABEL[v] ?? (v.endsWith('_chu') ? 'Số tiền bằng chữ' : t.fields.find(f => f.key === v)?.label)} onClick={() => insertVar(v)} className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-700 hover:border-blue-400 hover:text-blue-700">{v}</button>)}</div>
      {t.sections.map((s, i) => <div key={i} className="space-y-2 rounded-lg border border-slate-200 p-3">
        <div className="flex flex-wrap items-center gap-2"><input className={`${inp} min-w-0 flex-1 font-semibold`} maxLength={200} value={s.title} placeholder="ĐIỀU 1. TIÊU ĐỀ" onChange={e => setSec(i, { title: e.target.value })} />
          <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={s.appendix} onChange={e => setSec(i, { appendix: e.target.checked })} />Là phụ lục</label>
          <button type="button" aria-label="Lên" onClick={() => set({ sections: move(t.sections, i, -1) })} className="rounded p-1.5 hover:bg-slate-100"><ArrowUp size={14} /></button><button type="button" aria-label="Xuống" onClick={() => set({ sections: move(t.sections, i, 1) })} className="rounded p-1.5 hover:bg-slate-100"><ArrowDown size={14} /></button>
          <button type="button" aria-label="Xóa Điều" onClick={() => set({ sections: t.sections.filter((_, k) => k !== i) })} className="rounded p-1.5 text-red-600 hover:bg-red-50"><Trash2 size={14} /></button></div>
        <textarea ref={el => { bodyRefs.current[i] = el; }} className={`${area} min-h-[120px] font-mono text-[13px]`} maxLength={12000} value={s.body} onFocus={() => { focused.current = { si: i }; }} onChange={e => setSec(i, { body: e.target.value })} /></div>)}</section>

    {mode === 'edit' && <TemplateHistory id={id} currentVersion={version} />}
    {err && <Alert>{err}</Alert>}
    {!err && check && !check.ok && <p className="text-xs text-amber-600">⚠ {check.error}</p>}
    <div className="flex flex-wrap justify-between gap-2 pt-2"><Link href="/settings/contract-templates" className="inline-flex h-10 items-center rounded-md border border-slate-200 px-4 text-sm">Hủy</Link>
      <div className="flex gap-2"><button type="button" disabled={!check?.ok} onClick={() => setPreview(true)} className="inline-flex h-10 items-center gap-1.5 rounded-md border border-slate-200 px-4 text-sm disabled:opacity-50"><Eye size={15} />Xem thử PDF</button>
        <button type="button" disabled={busy} onClick={save} className="h-10 rounded-md bg-blue-600 px-5 text-sm font-medium text-white disabled:opacity-70">{busy ? 'Đang lưu…' : 'Lưu mẫu'}</button></div></div>
    {preview && <ContractPdfPreview path={`/api/contract-templates/${mode === 'edit' ? id : 'new'}/preview`} init={{ method: 'POST', json: { template: t } }} fileName="xem-thu-mau-hop-dong.pdf" title="Xem thử mẫu hợp đồng" note="Dữ liệu minh họa — không phải hợp đồng thật" onClose={() => setPreview(false)} />}</div>);
}
