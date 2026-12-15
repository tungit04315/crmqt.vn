'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Eye, EyeOff, Pencil } from 'lucide-react';
import { api } from '@/lib/api';
import { CONTRACT_TYPE_LABEL, GENDER_LABEL, KIND_LABEL, WORK_STATUS_LABEL } from '@/lib/hr-core';
import type { EmployeeDto } from '@/lib/server/hr';
import { errMsg } from '@/components/catalog/shared';
import { ErrorBanner, ghostBtn, panel } from '@/components/ui/kit';
import { STATUS_TONE } from './EmployeeList';

const Row = ({ l, children }: { l: string; children: React.ReactNode }) => <div><dt className="text-xs text-slate-500">{l}</dt><dd className="mt-0.5 text-sm font-medium text-slate-900">{children || <span className="text-slate-300">—</span>}</dd></div>;
const Card = ({ t, children }: { t: string; children: React.ReactNode }) => <section className={`${panel} p-5`}><h2 className="mb-4 text-sm font-semibold text-slate-900">{t}</h2><dl className="grid gap-4 sm:grid-cols-2">{children}</dl></section>;

function Secret({ id, field, masked, can }: { id: string; field: 'account' | 'cccd'; masked: string; can: boolean }) {
  const [val, setVal] = useState<string | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  if (!masked) return null;
  async function toggle() {
    if (val !== null) return setVal(null); setBusy(true); setErr(null);
    try { setVal((await api<{ value: string }>(`/api/hr/employees/${id}/reveal`, { method: 'POST', json: { field } })).value); } catch (e) { setErr(errMsg(e, 'Không xem được.')); } finally { setBusy(false); }
  }
  return <span className="inline-flex items-center gap-2 font-mono">{val ?? masked}{can && <button onClick={toggle} disabled={busy} title={val === null ? 'Hiện số đầy đủ (được ghi nhật ký)' : 'Ẩn'} className="text-slate-400 hover:text-blue-600">{val === null ? <Eye size={15} /> : <EyeOff size={15} />}</button>}{err && <span className="text-xs text-red-600">{err}</span>}</span>;
}
interface AuditItem { id: string; actorName: string; action: string; detail: { field?: string; fields?: string[] }; at: string | null }
const ACT: Record<string, string> = { create: 'Tạo hồ sơ', update: 'Cập nhật', reveal: 'Xem số đầy đủ' };

export default function EmployeeDetail({ id, role, uid }: { id: string; role: string; uid: string }) {
  const [e, setE] = useState<EmployeeDto | null>(null), [err, setErr] = useState<string | null>(null), [log, setLog] = useState<AuditItem[] | null>(null);
  useEffect(() => { api<EmployeeDto>(`/api/hr/employees/${id}`).then(setE).catch(x => setErr(errMsg(x, 'Không tải được hồ sơ.'))); }, [id]);
  useEffect(() => { if (e?.editable) api<{ items: AuditItem[] }>(`/api/hr/employees/${id}/audit`).then(r => setLog(r.items)).catch(() => setLog([])); }, [e?.editable, id]);
  if (err) return <ErrorBanner>{err}</ErrorBanner>;
  if (!e) return <p className="p-6 text-sm text-slate-400">Đang tải…</p>;
  const d = e.detail, own = !!e.uid && e.uid === uid, canAcc = e.editable || role === 'accountant' || own, canCccd = e.editable;
  return (<div className="space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="font-mono text-xs text-slate-500">{e.code}</div><h1 className="text-2xl font-bold text-slate-900">{e.fullName}</h1>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500"><span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_TONE[e.workStatus] ?? ''}`}>{WORK_STATUS_LABEL[e.workStatus as keyof typeof WORK_STATUS_LABEL] ?? e.workStatus}</span>{e.title}{e.departmentName && ` · ${e.departmentName}`}</div></div>
      <div className="flex gap-2">{(e.editable || role === 'accountant') && <Link href={`/hr/${e.id}/salary`} className={ghostBtn}>Lương cứng</Link>}{e.editable && <Link href={`/hr/${e.id}/edit`} className={ghostBtn}><Pencil size={14} />Sửa hồ sơ</Link>}</div></div>
    <div className="grid gap-4 lg:grid-cols-2">
      <Card t="Công việc"><Row l="Loại hồ sơ">{KIND_LABEL[e.kind as keyof typeof KIND_LABEL]}</Row><Row l="Hợp đồng lao động">{CONTRACT_TYPE_LABEL[e.contractType ?? ''] ?? ''}</Row><Row l="Ngày vào làm">{e.startDate}</Row><Row l="Ngày nghỉ việc">{e.endDate}</Row><Row l="Số điện thoại">{e.phone}</Row><Row l="Tài khoản CRM">{e.uid ? 'Đã liên kết' : 'Không có'}</Row></Card>
      {d && <Card t="Cá nhân"><Row l="Giới tính">{GENDER_LABEL[d.gender ?? ''] ?? ''}</Row><Row l="Ngày sinh">{d.dob}</Row><Row l="Email cá nhân">{d.personalEmail}</Row><Row l="Địa chỉ">{d.address}</Row><Row l="Liên hệ khẩn cấp">{d.emergencyName}</Row><Row l="SĐT khẩn cấp">{d.emergencyPhone}</Row><Row l="Mã số thuế">{d.taxCode}</Row><Row l="Số sổ BHXH">{d.insuranceNo}</Row></Card>}
      {d && <Card t="Ngân hàng & giấy tờ"><Row l="Ngân hàng">{d.bankName}</Row><Row l="Chủ tài khoản">{d.accountHolder}</Row><Row l="Số tài khoản"><Secret id={e.id} field="account" masked={d.accountMasked} can={canAcc} /></Row><Row l="CCCD / CMND"><Secret id={e.id} field="cccd" masked={d.cccdMasked} can={canCccd} /></Row></Card>}
    </div>
    {log && <section className={`${panel} p-5`}><h2 className="mb-3 text-sm font-semibold text-slate-900">Nhật ký truy cập & thay đổi</h2>
      {log.length === 0 ? <p className="text-sm text-slate-400">Chưa có.</p> : <ul className="divide-y divide-slate-100 text-sm">{log.map(a => <li key={a.id} className="flex flex-wrap justify-between gap-2 py-2"><span><b className="font-medium">{a.actorName}</b> · {ACT[a.action] ?? a.action}{a.detail.field ? ` (${a.detail.field === 'account' ? 'số tài khoản' : 'CCCD'})` : a.detail.fields?.length ? `: ${a.detail.fields.join(', ')}` : ''}</span><span className="text-xs text-slate-400">{a.at ? new Date(a.at).toLocaleString('vi-VN') : ''}</span></li>)}</ul>}</section>}
  </div>);
}
