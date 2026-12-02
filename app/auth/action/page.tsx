'use client';
// Trang xử lý liên kết email Firebase theo giao diện của hệ thống (thay trang mặc định của Firebase).
// Cần đặt "Action URL" trong Firebase Console → Authentication → Templates → Customize action URL = https://<tên-miền>/auth/action
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { applyActionCode, confirmPasswordReset, verifyPasswordResetCode } from 'firebase/auth';
import { CheckCircle2, Eye, EyeOff, Loader2, Lock, MailCheck, ShieldAlert } from 'lucide-react';
import { auth } from '@/lib/firebase/config';
import Brand from '@/components/auth/Brand';
import { actionError, checkPassword, parseActionParams, type ActionParams } from '@/lib/auth-action-core';

type St = { k: 'loading' } | { k: 'form'; email: string } | { k: 'done'; what: 'password' | 'email' } | { k: 'error'; msg: string };
const code = (e: unknown) => (e as { code?: string })?.code;
const input = 'h-[46px] w-full rounded-md border border-slate-200 pl-11 pr-11 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';
const BAR = ['bg-slate-200', 'bg-red-400', 'bg-amber-400', 'bg-lime-500', 'bg-emerald-500'], LABEL = ['', 'Yếu', 'Trung bình', 'Khá', 'Mạnh'];

export default function Page() {
  const [p, setP] = useState<ActionParams | null>(null), [st, setSt] = useState<St>({ k: 'loading' });
  const [pw, setPw] = useState(''), [pw2, setPw2] = useState(''), [show, setShow] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const params = parseActionParams(window.location.search); setP(params);
    if (!params.mode || !params.code) { setSt({ k: 'error', msg: 'Liên kết không đầy đủ hoặc không hợp lệ.' }); return; }
    (async () => {
      try {
        if (params.mode === 'resetPassword') setSt({ k: 'form', email: await verifyPasswordResetCode(auth, params.code) });
        else { await applyActionCode(auth, params.code); setSt({ k: 'done', what: 'email' }); }
      } catch (e) { setSt({ k: 'error', msg: actionError(code(e)) }); }
    })();
  }, []);
  const chk = checkPassword(pw, pw2);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (busy || !p) return;
    if (!chk.ok) { setErr(chk.error); return; }
    setBusy(true); setErr(null);
    try { await confirmPasswordReset(auth, p.code, pw); setSt({ k: 'done', what: 'password' }); } catch (x) { setErr(actionError(code(x))); } finally { setBusy(false); }
  }
  return (<main className="grid min-h-screen place-items-center bg-slate-50 p-6">
    <div className="w-full max-w-[460px] rounded-2xl border border-slate-100 bg-white p-8 shadow-lg">
      <div className="flex justify-center"><Brand /></div>
      {st.k === 'loading' && <div className="mt-10 flex flex-col items-center gap-3 pb-4 text-slate-500" role="status"><Loader2 className="animate-spin" /><span className="text-sm">Đang kiểm tra liên kết…</span></div>}
      {st.k === 'error' && <div className="mt-6 text-center"><span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-red-50 text-red-600"><ShieldAlert /></span>
        <h1 className="mt-4 text-xl font-semibold text-[#0b1f4d]">Liên kết không dùng được</h1><p role="alert" className="mt-2 text-sm text-slate-600">{st.msg}</p>
        <Link href="/forgot-password" className="mt-6 flex h-12 w-full items-center justify-center rounded-md bg-blue-600 font-medium text-white hover:bg-blue-700">Yêu cầu liên kết mới</Link></div>}
      {st.k === 'done' && <div className="mt-6 text-center"><span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-emerald-600">{st.what === 'password' ? <CheckCircle2 /> : <MailCheck />}</span>
        <h1 className="mt-4 text-xl font-semibold text-[#0b1f4d]">{st.what === 'password' ? 'Đã đặt mật khẩu thành công' : 'Đã xác minh email'}</h1>
        <p className="mt-2 text-sm text-slate-600">{st.what === 'password' ? 'Bạn có thể đăng nhập bằng mật khẩu mới.' : 'Email của bạn đã được xác minh.'}</p>
        <Link href="/login" className="mt-6 flex h-12 w-full items-center justify-center rounded-md bg-blue-600 font-medium text-white hover:bg-blue-700">Đến trang đăng nhập</Link></div>}
      {st.k === 'form' && <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
        <div className="text-center"><h1 className="text-2xl font-semibold text-[#0b1f4d]">Đặt mật khẩu</h1><p className="mt-1 text-sm text-slate-500">Cho tài khoản <b className="text-slate-800">{st.email}</b></p></div>
        {err && <div role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-600">{err}</div>}
        <div className="relative"><Lock size={18} className="absolute left-4 top-3.5 text-slate-500" />
          <input type={show ? 'text' : 'password'} autoComplete="new-password" autoFocus aria-label="Mật khẩu mới" value={pw} onChange={e => setPw(e.target.value)} placeholder="Mật khẩu mới" className={input} />
          <button type="button" aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} onClick={() => setShow(s => !s)} className="absolute right-3 top-3 text-slate-500 hover:text-slate-800">{show ? <EyeOff size={18} /> : <Eye size={18} />}</button></div>
        {pw && <div aria-live="polite"><div className="flex gap-1">{[1, 2, 3, 4].map(i => <i key={i} className={`h-1.5 flex-1 rounded-full ${chk.score >= i ? BAR[chk.score] : 'bg-slate-200'}`} />)}</div><span className="mt-1 block text-xs text-slate-500">Độ mạnh: {LABEL[chk.score] || 'Rất yếu'} · tối thiểu 8 ký tự, gồm chữ và số</span></div>}
        <div className="relative"><Lock size={18} className="absolute left-4 top-3.5 text-slate-500" />
          <input type={show ? 'text' : 'password'} autoComplete="new-password" aria-label="Nhập lại mật khẩu" value={pw2} onChange={e => setPw2(e.target.value)} placeholder="Nhập lại mật khẩu" className={input} /></div>
        <button disabled={busy} className="flex h-12 w-full items-center justify-center gap-2 rounded-md bg-blue-600 font-medium text-white hover:bg-blue-700 disabled:opacity-70">{busy && <Loader2 size={18} className="animate-spin" />}Lưu mật khẩu</button>
      </form>}
    </div></main>);
}
