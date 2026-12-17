'use client';
import { useEffect, useState } from 'react';
import { CalendarDays, Loader2, MapPin, Percent, Plus, Trash2, Wallet } from 'lucide-react';
import { api } from '@/lib/api';
import { CUSTOM_PREFIX, KINDS, commissionFor, kindName, type PayrollSettings, type Tier } from '@/lib/payroll-core';
import { errMsg } from '@/components/catalog/shared';
import { Alert, FormCard, inp, L } from '@/components/ui/form';
import { ghostBtn } from '@/components/ui/kit';

const DAYS = [[1, 'T2'], [2, 'T3'], [3, 'T4'], [4, 'T5'], [5, 'T6'], [6, 'T7'], [0, 'CN']] as const;
const vnd = (n: number) => n.toLocaleString('vi-VN');

function TierEditor({ tiers, onChange }: { tiers: Tier[]; onChange: (t: Tier[]) => void }) {
  const set = (i: number, k: keyof Tier, v: string) => onChange(tiers.map((t, j) => (j === i ? { ...t, [k]: v === '' ? ('' as unknown as number) : Number(v) } : t)));
  return (<div className="space-y-2 md:col-span-2">
    {tiers.length === 0 && <p className="text-xs text-slate-500">Chưa có bậc nào.</p>}
    {tiers.map((t, i) => <div key={i} className="flex flex-wrap items-center gap-2 text-sm"><span className="w-14 text-xs text-slate-500">Bậc {i + 1}</span>
      <span className="text-xs text-slate-500">Từ doanh thu</span><input type="number" min={0} className={`${inp} w-40`} value={t.from} disabled={i === 0} onChange={e => set(i, 'from', e.target.value)} /><span className="text-xs text-slate-500">đ</span>
      <span className="text-xs text-slate-500">Hoa hồng</span><input type="number" min={0} max={100} step="0.1" className={`${inp} w-24`} value={t.rate} onChange={e => set(i, 'rate', e.target.value)} /><span className="text-xs text-slate-500">%</span>
      {i > 0 && <button type="button" onClick={() => onChange(tiers.filter((_, j) => j !== i))} className="text-slate-400 hover:text-red-600" aria-label="Xóa bậc"><Trash2 size={15} /></button>}</div>)}
    <button type="button" className={ghostBtn} onClick={() => onChange([...tiers, tiers.length ? { from: (Number(tiers[tiers.length - 1].from) || 0) + 50_000_000, rate: Number(tiers[tiers.length - 1].rate) || 0 } : { from: 0, rate: 0 }])}><Plus size={14} />Thêm bậc</button></div>);
}

export default function PayrollSettingsEditor() {
  const [s, setS] = useState<PayrollSettings | null>(null), [canEdit, setCan] = useState(false), [err, setErr] = useState<string | null>(null), [ok, setOk] = useState(false), [busy, setBusy] = useState(false), [test, setTest] = useState('120000000');
  const [kindOn, setKindOn] = useState<Record<string, boolean>>({}), [tplNames, setTplNames] = useState<Record<string, string>>({});
  useEffect(() => { api<{ settings: PayrollSettings; canEdit: boolean }>('/api/payroll/settings').then(r => { setS(r.settings); setCan(r.canEdit); setKindOn(Object.fromEntries(Object.entries(r.settings.commission.byKind).map(([k, v]) => [k, !!v]))); }).catch(e => setErr(errMsg(e, 'Không tải được cấu hình.'))); }, []);
  useEffect(() => { api<{ items: { code: string; name: string }[] }>('/api/contract-templates').then(r => setTplNames(Object.fromEntries(r.items.map(t => [`${CUSTOM_PREFIX}${t.code}`, t.name])))).catch(() => undefined); }, []);
  if (!s) return err ? <Alert>{err}</Alert> : <p className="p-6 text-sm text-slate-400">Đang tải…</p>;
  const up = (p: Partial<PayrollSettings>) => { setS({ ...s, ...p }); setOk(false); };
  const upC = (p: Partial<PayrollSettings['commission']>) => up({ commission: { ...s.commission, ...p } });
  const dis = !canEdit, allKinds: string[] = [...KINDS, ...new Set([...Object.keys(tplNames), ...Object.keys(s.commission.byKind).filter(k => k.startsWith(CUSTOM_PREFIX))])];
  async function save() {
    if (!s || busy) return; setBusy(true); setErr(null); setOk(false);
    const body = { ...s, commission: { ...s.commission, byKind: Object.fromEntries(allKinds.map(k => [k, kindOn[k] ? s.commission.byKind[k] ?? [] : null])) } };
    try { const r = await api<{ settings: PayrollSettings }>('/api/payroll/settings', { method: 'PUT', json: body }); setS(r.settings); setOk(true); } catch (e) { setErr(errMsg(e, 'Không lưu được.')); } finally { setBusy(false); }
  }
  const rev = Number(test) || 0, tiers = s.commission.tiers.map(t => ({ from: Number(t.from), rate: Number(t.rate) }));
  return (<fieldset disabled={dis} className="mx-auto max-w-4xl space-y-4"><div><h1 className="text-2xl font-bold text-slate-900">Lương & hoa hồng</h1><p className="text-sm text-slate-500">Mọi con số do bạn nhập; hệ thống không đặt sẵn mức nào.{dis && ' (Chỉ xem — Quản trị viên / Giám đốc mới sửa được.)'}</p></div>
    {err && <Alert>{err}</Alert>}{ok && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">Đã lưu cấu hình.</p>}
    <FormCard icon={CalendarDays} title="Ngày công & giờ làm" sub="Dùng để tính lương theo ngày công và chấm công" tone="blue">
      <L t="Cách tính ngày công chuẩn"><select className={inp} value={s.standardDays.mode} onChange={e => up({ standardDays: { ...s.standardDays, mode: e.target.value as 'fixed' | 'auto' } })}><option value="auto">Tự đếm ngày làm việc trong tháng</option><option value="fixed">Số cố định mỗi tháng</option></select></L>
      {s.standardDays.mode === 'fixed' && <L t="Ngày công chuẩn / tháng"><input type="number" className={inp} min={1} max={31} value={s.standardDays.fixed} onChange={e => up({ standardDays: { ...s.standardDays, fixed: Number(e.target.value) } })} /></L>}
      <div className="md:col-span-2"><div className="mb-1 text-xs font-semibold text-slate-700">Ngày làm việc trong tuần</div><div className="flex flex-wrap gap-2">{DAYS.map(([d, l]) => <label key={d} className={`cursor-pointer rounded-full border px-3 py-1 text-sm ${s.workWeekdays.includes(d) ? 'border-blue-500 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-500'}`}><input type="checkbox" className="sr-only" checked={s.workWeekdays.includes(d)} onChange={() => up({ workWeekdays: s.workWeekdays.includes(d) ? s.workWeekdays.filter(x => x !== d) : [...s.workWeekdays, d] })} />{l}</label>)}</div></div>
      <L t="Giờ vào làm"><input type="time" className={inp} value={s.workStart} onChange={e => up({ workStart: e.target.value })} /></L>
      <L t="Giờ tan làm"><input type="time" className={inp} value={s.workEnd} onChange={e => up({ workEnd: e.target.value })} /></L>
      <L t="Số phút đi trễ được bỏ qua"><input type="number" min={0} className={inp} value={s.graceMinutes} onChange={e => up({ graceMinutes: Number(e.target.value) })} /></L>
      <L t="Ngày trả lương (hằng tháng)"><input type="number" min={1} max={31} className={inp} value={s.payday} onChange={e => up({ payday: Number(e.target.value) })} /></L>
      <L t="Làm từ … giờ tính nửa ngày công"><input type="number" min={0} step="0.5" className={inp} value={s.halfDayHours} onChange={e => up({ halfDayHours: Number(e.target.value) })} /></L>
      <L t="Làm từ … giờ tính đủ 1 ngày công"><input type="number" min={0} step="0.5" className={inp} value={s.fullDayHours} onChange={e => up({ fullDayHours: Number(e.target.value) })} /></L>
    </FormCard>
    <FormCard icon={MapPin} title="Vị trí chấm công" sub="Chỉ cho chấm công khi ở trong bán kính quanh công ty. Để trống = không giới hạn vị trí (vẫn lưu tọa độ)." tone="emerald">
      <L t="Vĩ độ"><input className={inp} inputMode="decimal" value={s.office?.lat ?? ''} onChange={e => up({ office: { lat: e.target.value as unknown as number, lng: s.office?.lng ?? ('' as unknown as number), radiusM: s.office?.radiusM ?? 100 } })} placeholder="10.7769" /></L>
      <L t="Kinh độ"><input className={inp} inputMode="decimal" value={s.office?.lng ?? ''} onChange={e => up({ office: { lat: s.office?.lat ?? ('' as unknown as number), lng: e.target.value as unknown as number, radiusM: s.office?.radiusM ?? 100 } })} placeholder="106.7009" /></L>
      <L t="Bán kính cho phép (mét)"><input type="number" min={20} className={inp} value={s.office?.radiusM ?? 100} onChange={e => up({ office: { lat: s.office?.lat ?? ('' as unknown as number), lng: s.office?.lng ?? ('' as unknown as number), radiusM: Number(e.target.value) } })} /></L>
      {!dis && <div className="flex items-end"><button type="button" className={ghostBtn} onClick={() => navigator.geolocation?.getCurrentPosition(p => up({ office: { lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), radiusM: s.office?.radiusM ?? 100 } }), () => setErr('Không lấy được vị trí hiện tại (hãy cho phép truy cập vị trí).'))}><MapPin size={14} />Dùng vị trí hiện tại của tôi</button></div>}
    </FormCard>
    <FormCard icon={Percent} title="Hoa hồng bán hàng" sub="Bậc thang theo doanh thu tháng của từng người" tone="amber">
      <L t="Cách áp tỷ lệ"><select className={inp} value={s.commission.method} onChange={e => upC({ method: e.target.value as 'progressive' | 'whole' })}><option value="progressive">Lũy tiến từng phần (phần nào áp % bậc đó)</option><option value="whole">Cả mức (đạt bậc nào áp % đó cho toàn bộ)</option></select></L>
      <L t="Chi khi ký hợp đồng (%)" hint="Phần còn lại chi khi khách thanh toán."><input type="number" min={0} max={100} className={inp} value={s.commission.onSignPercent} onChange={e => upC({ onSignPercent: Number(e.target.value) })} /></L>
      <div className="md:col-span-2 text-xs font-semibold text-slate-700">Bảng bậc thang chung</div><TierEditor tiers={s.commission.tiers} onChange={t => upC({ tiers: t })} />
      {allKinds.map(k => <div key={k} className="space-y-2 rounded-xl bg-slate-50 p-3 md:col-span-2"><label className="flex items-center gap-2 text-sm font-medium text-slate-800"><input type="checkbox" checked={kindOn[k]} onChange={e => { setKindOn({ ...kindOn, [k]: e.target.checked }); setOk(false); if (e.target.checked && !s.commission.byKind[k]) upC({ byKind: { ...s.commission.byKind, [k]: [{ from: 0, rate: 0 }] } }); }} />Bảng riêng cho {kindName(k, tplNames)}{k.startsWith(CUSTOM_PREFIX) && <span className="text-xs font-normal text-slate-500"> (mẫu hợp đồng tùy chỉnh)</span>}</label>
        {kindOn[k] && <TierEditor tiers={s.commission.byKind[k] ?? []} onChange={t => upC({ byKind: { ...s.commission.byKind, [k]: t } })} />}</div>)}
      <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50/50 p-3 md:col-span-2"><div className="flex flex-wrap items-center gap-2 text-sm"><span className="text-xs font-semibold text-slate-700">Tính thử (bảng chung): doanh thu</span><input type="number" className={`${inp} w-44`} value={test} onChange={e => setTest(e.target.value)} /><span className="text-xs">đ →</span><b>{vnd(commissionFor(rev, tiers, s.commission.method))} đ</b></div></div>
    </FormCard>
    {canEdit && <div className="sticky bottom-3 flex justify-end"><button onClick={save} disabled={busy} className="flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-6 text-sm font-semibold text-white shadow-lg disabled:opacity-60">{busy ? <Loader2 size={16} className="animate-spin" /> : <Wallet size={16} />}Lưu cấu hình</button></div>}
  </fieldset>);
}
