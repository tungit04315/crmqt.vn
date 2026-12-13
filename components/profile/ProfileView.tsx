'use client';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from 'firebase/auth';
import { AlertTriangle, CheckCircle2, Camera, ClipboardList, KeyRound, Loader2, ShieldCheck, Trash2, User } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { resizeAvatar } from '@/lib/avatar-client';
import { ROLE_LABEL } from '@/lib/user-core';
import { panel } from '@/components/ui/kit';
import { Alert, L, inp } from '@/components/ui/form';
import { notify } from '@/components/ui/notify';
import Avatar from './Avatar';

interface Me {
  profile: { uid: string; email: string; displayName: string; phoneNumber: string | null; avatarUrl: string | null; role: string; position: string | null; departmentName: string | null; authProvider: string; lastLoginAt: string | null };
  stats: { open: number; overdue: number; doneThisMonth: number; truncated: boolean };
}
const errText = (e: unknown, d: string) => (e instanceof ApiError || e instanceof Error ? e.message : d);
const PW_MSG: Record<string, string> = {
  'auth/wrong-password': 'Mật khẩu hiện tại không đúng.', 'auth/invalid-credential': 'Mật khẩu hiện tại không đúng.', 'auth/too-many-requests': 'Bạn thử quá nhiều lần. Vui lòng thử lại sau ít phút.',
  'auth/weak-password': 'Mật khẩu mới quá yếu.', 'auth/requires-recent-login': 'Vui lòng đăng xuất, đăng nhập lại rồi đổi mật khẩu.', 'auth/network-request-failed': 'Kết nối không thành công. Vui lòng kiểm tra mạng.',
};
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour12: false }) : '—');

export default function ProfileView() {
  const { user, refreshProfile } = useAuth();
  const [me, setMe] = useState<Me | null>(null), [loadErr, setLoadErr] = useState<string | null>(null);
  const load = useCallback(() => api<Me>('/api/me').then(r => { setMe(r); setLoadErr(null); }).catch(e => setLoadErr(errText(e, 'Không tải được hồ sơ.'))), []);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  if (loadErr) return <Alert>{loadErr}</Alert>;
  if (!me) return <p className="text-sm text-slate-500">Đang tải…</p>;
  const p = me.profile;
  return (<div className="mx-auto max-w-4xl space-y-4">
    <HeaderCard me={me} onChanged={async () => { await load(); await refreshProfile(); }} />
    <div className="grid gap-4 md:grid-cols-3">
      <Stat icon={<ClipboardList size={18} />} label="Công việc đang làm" value={me.stats.open} tone="text-blue-700 bg-blue-50" href="/tasks" />
      <Stat icon={<AlertTriangle size={18} />} label="Công việc quá hạn" value={me.stats.overdue} tone={me.stats.overdue ? 'text-red-700 bg-red-50' : 'text-slate-600 bg-slate-100'} href="/tasks" />
      <Stat icon={<CheckCircle2 size={18} />} label="Hoàn thành trong tháng" value={me.stats.doneThisMonth} tone="text-emerald-700 bg-emerald-50" href="/tasks" />
    </div>
    {me.stats.truncated && <p className="text-xs text-slate-400">Số liệu tính trên 500 công việc gần nhất của bạn.</p>}
    <InfoForm key={p.displayName + p.phoneNumber} me={me} onSaved={async () => { await load(); await refreshProfile(); }} />
    <ZaloCard />
    <SecurityCard me={me} email={p.email} canChange={p.authProvider === 'password' && !!user} />
  </div>);
}

function HeaderCard({ me, onChanged }: { me: Me; onChanged: () => Promise<void> }) {
  const p = me.profile, file = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(false);
  async function save(avatarUrl: string | null) {
    setBusy(true);
    try { await api('/api/me', { method: 'PATCH', json: { avatarUrl } }); notify.success(avatarUrl ? 'Đã cập nhật ảnh đại diện.' : 'Đã gỡ ảnh đại diện.'); await onChanged(); }
    catch (e) { notify.error(errText(e, 'Không lưu được ảnh.'), 'Cập nhật ảnh thất bại'); } finally { setBusy(false); }
  }
  async function pick(f: File | undefined) {
    if (!f) return; setBusy(true);
    try { const url = await resizeAvatar(f); await api('/api/me', { method: 'PATCH', json: { avatarUrl: url } }); notify.success('Đã cập nhật ảnh đại diện.'); await onChanged(); }
    catch (e) { notify.error(errText(e, 'Không xử lý được ảnh.'), 'Cập nhật ảnh thất bại'); } finally { setBusy(false); if (file.current) file.current.value = ''; }
  }
  return (<section className={`${panel} overflow-hidden`}>
    <div className="h-20 bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600" />
    <div className="flex flex-wrap items-end gap-4 px-6 pb-5">
      <div className="-mt-10 relative"><div className="rounded-full bg-white p-1 shadow-md"><Avatar name={p.displayName || p.email} url={p.avatarUrl} className="h-24 w-24 text-3xl" /></div>
        {busy && <span className="absolute inset-0 grid place-items-center rounded-full bg-white/70"><Loader2 className="animate-spin text-blue-600" /></span>}</div>
      <div className="min-w-0 flex-1 pt-2"><h1 className="truncate text-xl font-bold text-slate-900">{p.displayName || p.email}</h1>
        <p className="text-sm text-slate-500">{ROLE_LABEL[p.role as keyof typeof ROLE_LABEL] ?? p.role}{p.position ? ` · ${p.position}` : ''}{p.departmentName ? ` · ${p.departmentName}` : ''}</p></div>
      <div className="flex gap-2">
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e => void pick(e.target.files?.[0])} />
        <button type="button" disabled={busy} onClick={() => file.current?.click()} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"><Camera size={15} />Đổi ảnh</button>
        {p.avatarUrl && <button type="button" disabled={busy} onClick={() => void save(null)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 px-3 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-60"><Trash2 size={15} />Gỡ ảnh</button>}
      </div></div></section>);
}

function Stat({ icon, label, value, tone, href }: { icon: React.ReactNode; label: string; value: number; tone: string; href: string }) {
  return (<Link href={href} className={`${panel} flex items-center gap-3 p-4 transition hover:shadow-md`}><span className={`grid h-10 w-10 place-items-center rounded-xl ${tone}`}>{icon}</span>
    <span><span className="block text-2xl font-bold leading-none text-slate-900">{value}</span><span className="mt-1 block text-xs text-slate-500">{label}</span></span></Link>);
}

function InfoForm({ me, onSaved }: { me: Me; onSaved: () => Promise<void> }) {
  const p = me.profile, [name, setName] = useState(p.displayName), [phone, setPhone] = useState(p.phoneNumber ?? ''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const dirty = name.trim() !== p.displayName || phone.trim() !== (p.phoneNumber ?? '');
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api('/api/me', { method: 'PATCH', json: { displayName: name, phoneNumber: phone } }); notify.success('Đã lưu thông tin cá nhân.'); await onSaved(); }
    catch (x) { const m = errText(x, 'Không lưu được.'); setErr(m); notify.error(m, 'Lưu thất bại'); } finally { setBusy(false); }
  }
  const ro = (t: string, v: string) => <L t={t}><input readOnly value={v || '—'} className={`${inp} cursor-not-allowed bg-slate-50 text-slate-500`} /></L>;
  return (<form onSubmit={submit} className={`${panel} p-6`}>
    <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-slate-900"><User size={17} className="text-blue-600" />Thông tin cá nhân</h2>
    {err && <Alert>{err}</Alert>}
    <div className="mt-2 grid gap-4 md:grid-cols-2">
      <L t="Họ và tên *"><input value={name} maxLength={80} onChange={e => setName(e.target.value)} required className={inp} /></L>
      <L t="Số điện thoại"><input value={phone} maxLength={20} inputMode="tel" onChange={e => setPhone(e.target.value)} placeholder="0912 345 678" className={inp} /></L>
      {ro('Email đăng nhập', p.email)}{ro('Vai trò', ROLE_LABEL[p.role as keyof typeof ROLE_LABEL] ?? p.role)}{ro('Phòng ban', p.departmentName ?? '')}{ro('Chức vụ', p.position ?? '')}
    </div>
    <p className="mt-3 text-xs text-slate-400">Email, vai trò, phòng ban và chức vụ do Quản trị viên quản lý. Cần thay đổi, vui lòng liên hệ Quản trị viên.</p>
    <div className="mt-4 text-right"><button disabled={busy || !dirty} className="inline-flex h-10 items-center gap-2 rounded-md bg-blue-600 px-5 text-sm font-medium text-white disabled:opacity-60">{busy && <Loader2 size={15} className="animate-spin" />}Lưu thay đổi</button></div>
  </form>);
}

function SecurityCard({ me, email, canChange }: { me: Me; email: string; canChange: boolean }) {
  const { user } = useAuth(), [cur, setCur] = useState(''), [pw, setPw] = useState(''), [pw2, setPw2] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault(); setErr('');
    if (pw.length < 8) return setErr('Mật khẩu mới phải có ít nhất 8 ký tự.');
    if (pw !== pw2) return setErr('Mật khẩu nhập lại không khớp.');
    if (pw === cur) return setErr('Mật khẩu mới phải khác mật khẩu hiện tại.');
    if (!user) return;
    setBusy(true);
    try { await reauthenticateWithCredential(user, EmailAuthProvider.credential(email, cur)); await updatePassword(user, pw); setCur(''); setPw(''); setPw2(''); notify.success('Đã đổi mật khẩu.', 'Đổi mật khẩu thành công'); }
    catch (x) { const m = PW_MSG[(x as { code?: string })?.code ?? ''] ?? 'Không đổi được mật khẩu. Vui lòng thử lại.'; setErr(m); notify.error(m, 'Đổi mật khẩu thất bại'); } finally { setBusy(false); }
  }
  return (<section className={`${panel} p-6`}>
    <h2 className="mb-1 flex items-center gap-2 text-base font-semibold text-slate-900"><ShieldCheck size={17} className="text-blue-600" />Bảo mật</h2>
    <p className="mb-4 text-xs text-slate-500">Lần đăng nhập gần nhất: <b className="text-slate-700">{when(me.profile.lastLoginAt)}</b> · Hình thức: {me.profile.authProvider === 'google' ? 'Google' : 'Email và mật khẩu'}</p>
    {!canChange ? <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">Tài khoản này đăng nhập bằng Google nên mật khẩu do Google quản lý. Bạn đổi mật khẩu trong tài khoản Google.</p>
      : <form onSubmit={submit} className="space-y-3">
        {err && <Alert>{err}</Alert>}
        <div className="grid gap-4 md:grid-cols-3">
          <L t="Mật khẩu hiện tại"><input type="password" autoComplete="current-password" value={cur} onChange={e => setCur(e.target.value)} required className={inp} /></L>
          <L t="Mật khẩu mới (≥ 8 ký tự)"><input type="password" autoComplete="new-password" value={pw} onChange={e => setPw(e.target.value)} required className={inp} /></L>
          <L t="Nhập lại mật khẩu mới"><input type="password" autoComplete="new-password" value={pw2} onChange={e => setPw2(e.target.value)} required className={inp} /></L>
        </div>
        <div className="text-right"><button disabled={busy} className="inline-flex h-10 items-center gap-2 rounded-md border border-slate-200 px-5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60">{busy ? <Loader2 size={15} className="animate-spin" /> : <KeyRound size={15} />}Đổi mật khẩu</button></div>
      </form>}
  </section>);
}

function ZaloCard() {
  const [st, setSt] = useState<{ configured: boolean; linked: boolean; canSetup: boolean } | null>(null), [code, setCode] = useState<{ code: string; expiresAt: string } | null>(null), [busy, setBusy] = useState(false);
  const load = useCallback(() => api<{ configured: boolean; linked: boolean; canSetup: boolean }>('/api/zalo/link').then(setSt).catch(() => setSt({ configured: false, linked: false, canSetup: false })), []);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  // Đang chờ người dùng nhắn mã cho bot: hỏi lại trạng thái mỗi 4 giây
  useEffect(() => { if (!code || st?.linked) return; const t = setInterval(() => void load(), 4000); return () => clearInterval(t); }, [code, st?.linked, load]);
  useEffect(() => { if (st?.linked) setCode(null); }, [st?.linked]);
  async function make() { setBusy(true); try { setCode(await api<{ code: string; expiresAt: string }>('/api/zalo/link', { method: 'POST' })); } catch (e) { notify.error(errText(e, 'Không tạo được mã.'), 'Liên kết Zalo'); } finally { setBusy(false); } }
  async function unlink() { setBusy(true); try { await api('/api/zalo/link', { method: 'DELETE' }); notify.success('Đã hủy liên kết Zalo.'); await load(); } catch (e) { notify.error(errText(e, 'Không hủy được.'), 'Liên kết Zalo'); } finally { setBusy(false); } }
  async function setup() {
    setBusy(true);
    try {
      const r = await api<{ url: string; result: { ok?: boolean; description?: string; verification?: { ok?: boolean } } }>('/api/zalo/setup', { method: 'POST' });
      if (r.result?.ok === false) notify.error(r.result.description ?? 'Zalo từ chối đăng ký.', 'Đăng ký bot thất bại');
      else notify.success(r.result?.verification?.ok === false ? 'Đã đăng ký nhưng Zalo chưa gọi được địa chỉ nhận tin. Kiểm tra APP_BASE_URL.' : 'Đã đăng ký bot. Hãy nhắn lại mã cho bot.');
    } catch (e) { notify.error(errText(e, 'Không đăng ký được.'), 'Đăng ký bot thất bại'); } finally { setBusy(false); }
  }
  if (!st) return null;
  return (<section className={`${panel} p-6`}>
    <h2 className="mb-1 flex items-center justify-between text-base font-semibold text-slate-900">Liên kết Zalo
      {st.canSetup && st.configured && <button type="button" disabled={busy} onClick={() => void setup()} className="h-8 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-600 hover:bg-slate-50">Đăng ký bot (quản trị)</button>}</h2>
    <p className="mb-3 text-xs text-slate-500">Để nhận nhắc việc qua Zalo (với công việc chọn “Nhắc qua Zalo”).</p>
    {!st.configured ? <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">Hệ thống chưa bật Zalo Bot.</p>
      : st.linked ? <div className="flex flex-wrap items-center gap-3"><span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700"><CheckCircle2 size={16} />Đã liên kết Zalo</span>
        <button type="button" disabled={busy} onClick={() => void unlink()} className="h-9 rounded-lg border border-red-200 px-3 text-sm text-red-600 hover:bg-red-50">Hủy liên kết</button></div>
      : <div className="space-y-3 text-sm text-slate-700">
        {code ? <div className="rounded-xl bg-blue-50 p-4"><p>Mở Zalo, tìm bot của công ty và nhắn đúng mã này (có hiệu lực 15 phút):</p>
          <p className="my-2 font-mono text-3xl font-bold tracking-[0.3em] text-blue-700">{code.code}</p><p className="text-xs text-slate-500">Trang sẽ tự cập nhật khi liên kết xong.</p></div> : null}
        <button type="button" disabled={busy} onClick={() => void make()} className="inline-flex h-10 items-center gap-2 rounded-md bg-blue-600 px-5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60">{busy && <Loader2 size={15} className="animate-spin" />}{code ? 'Tạo mã mới' : 'Lấy mã liên kết'}</button></div>}
  </section>);
}
