'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, KeyRound, Lock, Pencil, Plus, Search, Unlock, X } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { ROLE_LABEL, ROLE_SCOPE, STATUS_LABEL, NEEDS_DEPARTMENT, type RoleKey, type StatusKey } from '@/lib/user-core';
import { ErrorBanner, focusRing, ghostBtn, panel, selectCls, Skeleton } from '@/components/ui/kit';

interface U { uid: string; email: string; displayName: string; phoneNumber: string | null; role: string; departmentId: string | null; departmentName: string | null; position: string | null; status: string; lastLoginAt: string | null; editable: boolean }
interface Data { users: U[]; departments: { id: string; name: string }[]; roles: { value: RoleKey; label: string }[]; me: string }
const STATUS_CLS: Record<string, string> = { active: 'bg-emerald-50 text-emerald-700', inactive: 'bg-amber-50 text-amber-700', suspended: 'bg-red-50 text-red-700' };
const inputCls = `h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm ${focusRing}`;
const ago = (iso: string | null) => (iso ? new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }) : 'Chưa đăng nhập');
const msg = (e: unknown) => (e instanceof ApiError ? e.message : 'Có lỗi xảy ra. Vui lòng thử lại.');

export default function UsersView() {
  const [d, setD] = useState<Data | null>(null), [err, setErr] = useState(''), [q, setQ] = useState(''), [fr, setFr] = useState(''), [fs, setFs] = useState('');
  const [modal, setModal] = useState<{ user?: U } | null>(null), [link, setLink] = useState<{ title: string; url: string | null; emailed?: boolean } | null>(null), [busy, setBusy] = useState('');
  const load = useCallback(async () => { try { setD(await api<Data>('/api/users')); setErr(''); } catch (e) { setErr(msg(e)); } }, []);
  useEffect(() => { void load(); }, [load]);
  const rows = useMemo(() => (d?.users ?? []).filter(u => (!fr || u.role === fr) && (!fs || u.status === fs) && (!q.trim() || `${u.displayName} ${u.email} ${u.position ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()))), [d, q, fr, fs]);
  const act = async (u: U, kind: 'lock' | 'unlock' | 'reset') => {
    if (kind === 'lock' && !window.confirm(`Khóa tài khoản ${u.displayName}? Người này sẽ bị đăng xuất và không thể đăng nhập.`)) return;
    setBusy(u.uid); setErr('');
    try {
      if (kind === 'reset') { const r = await api<{ setupLink: string }>(`/api/users/${u.uid}/reset`, { method: 'POST', json: {} }); setLink({ title: `Liên kết đặt lại mật khẩu cho ${u.displayName}`, url: r.setupLink }); }
      else await api(`/api/users/${u.uid}`, { method: 'PATCH', json: { status: kind === 'lock' ? 'suspended' : 'active' } });
      await load();
    } catch (e) { setErr(msg(e)); } finally { setBusy(''); }
  };
  return (<div className="space-y-4">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-xl font-bold text-slate-900">Tài khoản & Phân quyền</h1><p className="text-sm text-slate-500">Quản lý nhân viên, vai trò và phạm vi dữ liệu. Tài khoản không bị xóa, chỉ khóa để giữ lịch sử.</p></div>
      <button type="button" onClick={() => setModal({})} disabled={!d} className={`inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 ${focusRing}`}><Plus size={16} />Thêm tài khoản</button>
    </div>
    {err && <ErrorBanner>{err}</ErrorBanner>}
    <div className="flex flex-wrap gap-2">
      <label className="relative min-w-[220px] flex-1"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input aria-label="Tìm nhân viên" className={`${inputCls} pl-9`} placeholder="Tìm theo tên, email, chức danh…" value={q} onChange={e => setQ(e.target.value)} /></label>
      <select aria-label="Lọc vai trò" className={selectCls} value={fr} onChange={e => setFr(e.target.value)}><option value="">Tất cả vai trò</option>{Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      <select aria-label="Lọc trạng thái" className={selectCls} value={fs} onChange={e => setFs(e.target.value)}><option value="">Mọi trạng thái</option>{Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
    </div>
    <div className={`${panel} overflow-x-auto`}>
      <table className="w-full min-w-[820px] text-sm"><thead><tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-500"><th className="p-3">Nhân viên</th><th className="p-3">Vai trò</th><th className="p-3">Phòng ban</th><th className="p-3">Trạng thái</th><th className="p-3">Đăng nhập gần nhất</th><th className="p-3 text-right">Thao tác</th></tr></thead>
        <tbody>{!d ? Array.from({ length: 4 }, (_, i) => <tr key={i}><td colSpan={6} className="p-3"><Skeleton className="h-8" /></td></tr>) : !rows.length ? <tr><td colSpan={6} className="p-8 text-center text-slate-400">Không có tài khoản phù hợp.</td></tr> : rows.map(u => (
          <tr key={u.uid} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
            <td className="p-3"><b className="block text-slate-900">{u.displayName}{u.uid === d.me && <span className="ml-1.5 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">Bạn</span>}</b><span className="text-xs text-slate-500">{u.email}{u.position ? ` · ${u.position}` : ''}</span></td>
            <td className="p-3" title={ROLE_SCOPE[u.role as RoleKey]}>{ROLE_LABEL[u.role as RoleKey] ?? u.role}</td><td className="p-3 text-slate-600">{u.departmentName ?? '—'}</td>
            <td className="p-3"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CLS[u.status] ?? ''}`}>{STATUS_LABEL[u.status as StatusKey] ?? u.status}</span></td><td className="p-3 text-xs text-slate-500">{ago(u.lastLoginAt)}</td>
            <td className="p-3"><div className="flex justify-end gap-1.5">{u.editable ? (<>
              <button type="button" aria-label={`Sửa ${u.displayName}`} title="Sửa" onClick={() => setModal({ user: u })} className={`${ghostBtn} !px-2.5`}><Pencil size={14} /></button>
              <button type="button" aria-label={`Đặt lại mật khẩu ${u.displayName}`} title="Tạo liên kết đặt lại mật khẩu" disabled={busy === u.uid} onClick={() => act(u, 'reset')} className={`${ghostBtn} !px-2.5`}><KeyRound size={14} /></button>
              {u.status === 'active' ? <button type="button" title="Khóa tài khoản" aria-label={`Khóa ${u.displayName}`} disabled={busy === u.uid} onClick={() => act(u, 'lock')} className={`${ghostBtn} !px-2.5 text-red-600`}><Lock size={14} /></button>
                : <button type="button" title="Mở khóa / kích hoạt" aria-label={`Mở khóa ${u.displayName}`} disabled={busy === u.uid} onClick={() => act(u, 'unlock')} className={`${ghostBtn} !px-2.5 text-emerald-600`}><Unlock size={14} /></button>}</>) : <span className="text-xs text-slate-400">—</span>}</div></td></tr>))}</tbody></table>
    </div>
    <details className="text-xs text-slate-500"><summary className="cursor-pointer font-medium text-slate-600">Bảng phạm vi quyền của từng vai trò</summary><ul className="mt-2 grid gap-1 sm:grid-cols-2">{Object.entries(ROLE_LABEL).map(([k, v]) => <li key={k}><b>{v}:</b> {ROLE_SCOPE[k as RoleKey]}</li>)}</ul></details>
    {modal && d && <UserModal data={d} user={modal.user} onClose={() => setModal(null)} onSaved={async r => { setModal(null); if (r) setLink({ title: 'Đã tạo tài khoản', url: r.setupLink, emailed: r.emailed }); await load(); }} />}
    {link && <Dialog title={link.title} onClose={() => setLink(null)}>
      {link.emailed && <p className="mb-2 rounded-lg bg-emerald-50 p-2.5 text-sm text-emerald-700">Đã gửi email hướng dẫn đặt mật khẩu cho nhân viên.</p>}
      {link.url ? (<><p className="mb-2 text-sm text-slate-600">Gửi liên kết này cho nhân viên để đặt mật khẩu (chỉ dùng một lần, hết hạn sau một thời gian):</p>
        <div className="flex gap-2"><input readOnly aria-label="Liên kết" value={link.url} onFocus={e => e.currentTarget.select()} className={`${inputCls} text-xs`} /><button type="button" className={ghostBtn} onClick={() => navigator.clipboard?.writeText(link.url!)}><Copy size={14} />Chép</button></div></>)
        : <p className="text-sm text-amber-700">Chưa tạo được liên kết đặt mật khẩu. Nhân viên có thể dùng "Quên mật khẩu" ở trang đăng nhập.</p>}
    </Dialog>}
  </div>);
}

function Dialog({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k); }, [onClose]);
  return (<div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4" role="dialog" aria-modal="true" aria-label={title} onMouseDown={e => e.target === e.currentTarget && onClose()}>
    <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"><div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-bold text-slate-900">{title}</h2><button type="button" aria-label="Đóng" onClick={onClose} className={`rounded-md p-1 text-slate-500 hover:bg-slate-100 ${focusRing}`}><X size={18} /></button></div>{children}</div></div>);
}

// Phải khai báo NGOÀI UserModal: nếu định nghĩa bên trong, mỗi lần gõ phím React tạo lại component → ô nhập mất con trỏ sau mỗi ký tự.
function L({ t, children }: { t: string; children: React.ReactNode }) { return <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700">{t}</span>{children}</label>; }

function UserModal({ data, user, onClose, onSaved }: { data: Data; user?: U; onClose: () => void; onSaved: (r?: { setupLink: string | null; emailed: boolean }) => void }) {
  const [f, setF] = useState({ email: user?.email ?? '', displayName: user?.displayName ?? '', phoneNumber: user?.phoneNumber ?? '', role: (user?.role ?? 'sales') as string, departmentId: user?.departmentId ?? '', position: user?.position ?? '' });
  const [err, setErr] = useState(''), [saving, setSaving] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF(p => ({ ...p, [k]: e.target.value }));
  const needDep = NEEDS_DEPARTMENT.includes(f.role as RoleKey);
  const roles = user && !data.roles.some(r => r.value === user.role) ? [{ value: user.role as RoleKey, label: ROLE_LABEL[user.role as RoleKey] }, ...data.roles] : data.roles;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true); setErr('');
    try {
      if (user) { await api(`/api/users/${user.uid}`, { method: 'PATCH', json: { displayName: f.displayName, phoneNumber: f.phoneNumber, role: f.role, departmentId: f.departmentId, position: f.position } }); onSaved(); }
      else onSaved(await api<{ setupLink: string | null; emailed: boolean }>('/api/users', { method: 'POST', json: f }));
    } catch (x) { setErr(msg(x)); setSaving(false); }
  };
  return (<Dialog title={user ? 'Sửa tài khoản' : 'Thêm tài khoản'} onClose={onClose}>
    <form onSubmit={submit} className="space-y-3">
      <L t="Email đăng nhập *"><input className={inputCls} type="email" required disabled={!!user} value={f.email} onChange={set('email')} /></L>
      <L t="Họ và tên *"><input className={inputCls} required minLength={2} maxLength={80} value={f.displayName} onChange={set('displayName')} /></L>
      <div className="grid gap-3 sm:grid-cols-2"><L t="Số điện thoại"><input className={inputCls} value={f.phoneNumber} onChange={set('phoneNumber')} /></L><L t="Chức danh"><input className={inputCls} maxLength={80} value={f.position} onChange={set('position')} /></L></div>
      <div className="grid gap-3 sm:grid-cols-2">
        <L t="Vai trò *"><select className={`${inputCls}`} value={f.role} onChange={set('role')}>{roles.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}</select></L>
        <L t={needDep ? 'Phòng ban *' : 'Phòng ban'}><select className={inputCls} required={needDep} value={f.departmentId} onChange={set('departmentId')}><option value="">— Không —</option>{data.departments.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></L></div>
      <p className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600"><b>{ROLE_LABEL[f.role as RoleKey]}:</b> {ROLE_SCOPE[f.role as RoleKey]}</p>
      {!user && <p className="text-xs text-slate-500">Hệ thống sẽ tạo tài khoản và gửi liên kết để nhân viên tự đặt mật khẩu.</p>}
      {err && <ErrorBanner>{err}</ErrorBanner>}
      <div className="flex justify-end gap-2 pt-1"><button type="button" className={ghostBtn} onClick={onClose}>Hủy</button><button type="submit" disabled={saving} className={`h-9 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 ${focusRing}`}>{saving ? 'Đang lưu…' : user ? 'Lưu thay đổi' : 'Tạo tài khoản'}</button></div>
    </form></Dialog>);
}
