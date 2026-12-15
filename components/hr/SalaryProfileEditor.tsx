'use client';
import { useEffect, useState } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import type { SalaryProfile } from '@/lib/payroll-calc';
import { errMsg } from '@/components/catalog/shared';
import { Alert, inp } from '@/components/ui/form';
import { ghostBtn, panel } from '@/components/ui/kit';

interface Res { employee: { code: string; fullName: string; kind: string }; profile: SalaryProfile; canEdit: boolean }
export default function SalaryProfileEditor({ id }: { id: string }) {
  const [r, setR] = useState<Res | null>(null), [p, setP] = useState<SalaryProfile | null>(null), [err, setErr] = useState<string | null>(null), [ok, setOk] = useState(false), [busy, setBusy] = useState(false);
  useEffect(() => { api<Res>(`/api/payroll/profile/${id}`).then(x => { setR(x); setP(x.profile); }).catch(e => setErr(errMsg(e, 'Không tải được hồ sơ lương.'))); }, [id]);
  if (!r || !p) return err ? <Alert>{err}</Alert> : <p className="p-6 text-sm text-slate-400">Đang tải…</p>;
  const set = (x: SalaryProfile) => { setP(x); setOk(false); }, dis = !r.canEdit;
  async function save() { if (!p || busy) return; setBusy(true); setErr(null); try { await api(`/api/payroll/profile/${id}`, { method: 'PUT', json: p }); setOk(true); } catch (e) { setErr(errMsg(e, 'Không lưu được.')); } finally { setBusy(false); } }
  return (<fieldset disabled={dis} className="space-y-4"><div><div className="font-mono text-xs text-slate-500">{r.employee.code}</div><h1 className="text-2xl font-bold text-slate-900">Lương cứng · {r.employee.fullName}</h1>{dis && <p className="text-sm text-slate-500">Chỉ xem — Quản trị viên / Giám đốc mới sửa được.</p>}</div>
    {err && <Alert>{err}</Alert>}{ok && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">Đã lưu.</p>}
    <section className={`${panel} space-y-3 p-5`}><h2 className="text-sm font-semibold text-slate-900">Cách tính lương cơ bản</h2>
      <select className={inp} value={p.payBasis} onChange={e => set({ ...p, payBasis: e.target.value as 'attendance' | 'fixed' })}><option value="attendance">Theo ngày công (lương ÷ ngày công chuẩn × ngày công thực tế)</option><option value="fixed">Cố định mỗi kỳ (không phụ thuộc chấm công)</option></select></section>
    <section className={`${panel} space-y-3 p-5`}><h2 className="text-sm font-semibold text-slate-900">Mức lương cơ bản theo ngày hiệu lực</h2><p className="text-xs text-slate-500">Khi tăng lương, thêm một dòng với ngày hiệu lực mới. Kỳ lương dùng mức có hiệu lực tới cuối tháng đó.</p>
      {p.rates.map((x, i) => <div key={i} className="flex flex-wrap items-center gap-2"><span className="text-xs text-slate-500">Từ ngày</span><input type="date" className={`${inp} w-44`} value={x.from} onChange={e => set({ ...p, rates: p.rates.map((y, j) => (j === i ? { ...y, from: e.target.value } : y)) })} />
        <span className="text-xs text-slate-500">Lương</span><input type="number" min={0} className={`${inp} w-48`} value={x.amount} onChange={e => set({ ...p, rates: p.rates.map((y, j) => (j === i ? { ...y, amount: Number(e.target.value) } : y)) })} /><span className="text-xs text-slate-500">đ</span>
        <button type="button" onClick={() => set({ ...p, rates: p.rates.filter((_, j) => j !== i) })} className="text-slate-400 hover:text-red-600" aria-label="Xóa"><Trash2 size={15} /></button></div>)}
      <button type="button" className={ghostBtn} onClick={() => set({ ...p, rates: [...p.rates, { from: new Date().toISOString().slice(0, 10), amount: p.rates.at(-1)?.amount ?? 0 }] })}><Plus size={14} />Thêm mức lương</button></section>
    <section className={`${panel} space-y-3 p-5`}><h2 className="text-sm font-semibold text-slate-900">Phụ cấp & khấu trừ cố định hằng tháng</h2><p className="text-xs text-slate-500">Ví dụ phụ cấp ăn trưa, xăng xe; khấu trừ BHXH, thuế TNCN (nhập tay).</p>
      {p.items.map((x, i) => <div key={i} className="flex flex-wrap items-center gap-2"><select className={`${inp} w-32`} value={x.kind} onChange={e => set({ ...p, items: p.items.map((y, j) => (j === i ? { ...y, kind: e.target.value as 'allowance' | 'deduction' } : y)) })}><option value="allowance">Phụ cấp (+)</option><option value="deduction">Khấu trừ (−)</option></select>
        <input className={`${inp} w-56`} placeholder="Tên khoản" maxLength={60} value={x.name} onChange={e => set({ ...p, items: p.items.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)) })} />
        <input type="number" min={0} className={`${inp} w-40`} value={x.amount} onChange={e => set({ ...p, items: p.items.map((y, j) => (j === i ? { ...y, amount: Number(e.target.value) } : y)) })} /><span className="text-xs text-slate-500">đ</span>
        <button type="button" onClick={() => set({ ...p, items: p.items.filter((_, j) => j !== i) })} className="text-slate-400 hover:text-red-600" aria-label="Xóa"><Trash2 size={15} /></button></div>)}
      <button type="button" className={ghostBtn} onClick={() => set({ ...p, items: [...p.items, { kind: 'allowance', name: '', amount: 0 }] })}><Plus size={14} />Thêm khoản</button></section>
    {r.canEdit && <div className="flex justify-end"><button onClick={save} disabled={busy} className="flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-6 text-sm font-semibold text-white disabled:opacity-60">{busy && <Loader2 size={16} className="animate-spin" />}Lưu hồ sơ lương</button></div>}
  </fieldset>);
}
