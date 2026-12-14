'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Banknote, BriefcaseBusiness, Loader2, ShieldCheck, UserRound } from 'lucide-react';
import { api } from '@/lib/api';
import { CONTRACT_TYPE_LABEL, GENDER_LABEL, KIND_LABEL, WORK_STATUS_LABEL } from '@/lib/hr-core';
import type { EmployeeDto } from '@/lib/server/hr';
import { errMsg } from '@/components/catalog/shared';
import { Alert, FormCard, inp, L, newRequestId } from '@/components/ui/form';
import { panel } from '@/components/ui/kit';

interface Meta { departments: { id: string; name: string }[]; banks: { bin: string; name: string }[]; freeUsers: { uid: string; name: string }[] }
/** Tạo / sửa hồ sơ nhân sự. Số tài khoản & CCCD: để trống khi sửa = giữ nguyên; gõ mới = thay thế (mã hóa ở máy chủ). */
export default function EmployeeForm({ initial }: { initial?: EmployeeDto }) {
  const router = useRouter(), rid = useRef(newRequestId()), d = initial?.detail;
  const [f, setF] = useState({ fullName: initial?.fullName ?? '', kind: initial?.kind ?? 'staff', uid: initial?.uid ?? '', gender: d?.gender ?? '', dob: d?.dob ?? '', phone: initial?.phone ?? '', personalEmail: d?.personalEmail ?? '', address: d?.address ?? '',
    emergencyName: d?.emergencyName ?? '', emergencyPhone: d?.emergencyPhone ?? '', departmentId: initial?.departmentId ?? '', title: initial?.title ?? '', startDate: initial?.startDate ?? '', endDate: initial?.endDate ?? '', contractType: initial?.contractType ?? '',
    workStatus: initial?.workStatus ?? 'working', taxCode: d?.taxCode ?? '', insuranceNo: d?.insuranceNo ?? '', bankBin: d?.bankBin ?? '', accountHolder: d?.accountHolder ?? '' });
  const [account, setAccount] = useState(''), [cccd, setCccd] = useState(''), [meta, setMeta] = useState<Meta | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  useEffect(() => { api<Meta>('/api/hr/meta').then(setMeta).catch(e => setErr(errMsg(e, 'Không tải được danh mục.'))); }, []);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF(p => ({ ...p, [k]: e.target.value }));
  const collab = f.kind === 'collaborator';
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (busy) return; setErr(null);
    if (f.fullName.trim().length < 2) return setErr('Vui lòng nhập họ tên.');
    setBusy(true);
    const json: Record<string, unknown> = { ...f, uid: collab ? '' : f.uid };
    if (account || !initial) json.account = account; if (cccd || !initial) json.cccd = cccd;
    try {
      if (initial) { await api(`/api/hr/employees/${initial.id}`, { method: 'PATCH', json }); router.push(`/hr/${initial.id}`); }
      else { const r = await api<{ id: string }>('/api/hr/employees', { method: 'POST', json: { ...json, requestId: rid.current } }); router.push(`/hr/${r.id}`); }
    } catch (x) { setErr(errMsg(x, 'Không lưu được hồ sơ.')); setBusy(false); }
  }
  const users = [...(meta?.freeUsers ?? []), ...(initial?.uid && !meta?.freeUsers.some(u => u.uid === initial.uid) ? [{ uid: initial.uid, name: initial.fullName }] : [])];
  return (<form onSubmit={submit} className="space-y-4" noValidate>{err && <Alert>{err}</Alert>}
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]"><div className="space-y-4">
      <FormCard icon={UserRound} title="Thông tin cá nhân" sub="Họ tên, liên hệ và người liên hệ khẩn cấp">
        <L t="Họ và tên *" wide><input className={inp} value={f.fullName} onChange={set('fullName')} maxLength={80} autoFocus /></L>
        <L t="Loại hồ sơ"><select className={inp} value={f.kind} onChange={set('kind')}>{Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></L>
        <L t="Tài khoản CRM" hint={collab ? 'Cộng tác viên không đăng nhập CRM.' : 'Liên kết để nhân viên xem phiếu lương của mình.'}><select className={inp} value={collab ? '' : f.uid} onChange={set('uid')} disabled={collab}><option value="">Không liên kết</option>{users.map(u => <option key={u.uid} value={u.uid}>{u.name}</option>)}</select></L>
        <L t="Giới tính"><select className={inp} value={f.gender} onChange={set('gender')}><option value="">—</option>{Object.entries(GENDER_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></L>
        <L t="Ngày sinh"><input type="date" className={inp} value={f.dob} onChange={set('dob')} /></L>
        <L t="Số điện thoại"><input className={inp} value={f.phone} onChange={set('phone')} maxLength={20} /></L>
        <L t="Email cá nhân"><input className={inp} value={f.personalEmail} onChange={set('personalEmail')} maxLength={120} /></L>
        <L t="Địa chỉ" wide><input className={inp} value={f.address} onChange={set('address')} maxLength={200} /></L>
        <L t="Người liên hệ khẩn cấp"><input className={inp} value={f.emergencyName} onChange={set('emergencyName')} maxLength={80} /></L>
        <L t="SĐT khẩn cấp"><input className={inp} value={f.emergencyPhone} onChange={set('emergencyPhone')} maxLength={20} /></L>
      </FormCard>
      <FormCard icon={BriefcaseBusiness} title="Công việc" sub="Phòng ban, chức danh và hợp đồng lao động" tone="emerald">
        <L t="Phòng ban"><select className={inp} value={f.departmentId} onChange={set('departmentId')}><option value="">—</option>{meta?.departments.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></L>
        <L t="Chức danh"><input className={inp} value={f.title} onChange={set('title')} maxLength={80} /></L>
        <L t="Ngày vào làm"><input type="date" className={inp} value={f.startDate} onChange={set('startDate')} /></L>
        <L t="Ngày nghỉ việc"><input type="date" className={inp} value={f.endDate} onChange={set('endDate')} /></L>
        <L t="Loại hợp đồng"><select className={inp} value={f.contractType} onChange={set('contractType')}><option value="">—</option>{Object.entries(CONTRACT_TYPE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></L>
        <L t="Trạng thái làm việc"><select className={inp} value={f.workStatus} onChange={set('workStatus')}>{Object.entries(WORK_STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></L>
        <L t="Mã số thuế cá nhân"><input className={inp} value={f.taxCode} onChange={set('taxCode')} maxLength={14} /></L>
        <L t="Số sổ BHXH"><input className={inp} value={f.insuranceNo} onChange={set('insuranceNo')} maxLength={15} /></L>
      </FormCard>
      <FormCard icon={Banknote} title="Ngân hàng nhận lương & giấy tờ" sub="Số tài khoản và CCCD được mã hóa khi lưu" tone="amber">
        <L t="Ngân hàng"><select className={inp} value={f.bankBin} onChange={set('bankBin')}><option value="">—</option>{meta?.banks.map(b => <option key={b.bin} value={b.bin}>{b.name}</option>)}</select></L>
        <L t="Tên chủ tài khoản" hint="Viết hoa không dấu theo thẻ."><input className={inp} value={f.accountHolder} onChange={e => setF(p => ({ ...p, accountHolder: e.target.value.toUpperCase() }))} maxLength={80} /></L>
        <L t="Số tài khoản" hint={initial && d?.accountMasked ? `Hiện: ${d.accountMasked}. Để trống để giữ nguyên.` : undefined}><input className={inp} value={account} onChange={e => setAccount(e.target.value)} maxLength={30} autoComplete="off" inputMode="numeric" /></L>
        <L t="CCCD / CMND" hint={initial && d?.cccdMasked ? `Hiện: ${d.cccdMasked}. Để trống để giữ nguyên.` : undefined}><input className={inp} value={cccd} onChange={e => setCccd(e.target.value)} maxLength={14} autoComplete="off" inputMode="numeric" /></L>
      </FormCard></div>
      <div className="space-y-4 lg:sticky lg:top-4"><section className={`${panel} overflow-hidden`}>
        <div className="flex items-center gap-3 bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-4 text-white"><span className="grid h-10 w-10 place-items-center rounded-xl bg-white/20"><ShieldCheck size={20} /></span>
          <div><div className="text-xs text-blue-100">Hồ sơ nhân sự</div><div className="font-mono text-base font-bold">{initial?.code ?? 'Mã tự động'}</div></div></div>
        <div className="space-y-3 p-5"><p className="text-xs leading-relaxed text-slate-500">Thông tin lương, ngân hàng và CCCD chỉ Quản trị viên, Giám đốc (và Kế toán với ngân hàng) được xem. Mọi lần xem số đầy đủ hoặc chỉnh sửa đều được ghi nhật ký.</p>
          <button disabled={busy} className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 text-sm font-semibold text-white disabled:opacity-60">{busy && <Loader2 size={16} className="animate-spin" />}{initial ? 'Lưu thay đổi' : 'Tạo hồ sơ'}</button>
          <button type="button" onClick={() => router.back()} className="h-10 w-full rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50">Hủy</button></div></section></div></div></form>);
}
