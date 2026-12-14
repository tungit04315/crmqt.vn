'use client';
import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, LogIn, LogOut, MapPin } from 'lucide-react';
import { api } from '@/lib/api';
import { vnTime } from '@/lib/attendance-core';
import type { DayDto } from '@/lib/server/attendance';
import { errMsg } from '@/components/catalog/shared';
import { Alert } from '@/components/ui/form';
import { ErrorBanner, ghostBtn, panel } from '@/components/ui/kit';

interface Today { employeeId: string; name: string; date: string; day: DayDto | null; office: boolean; radiusM: number | null; workStart: string; workEnd: string }
interface Month { month: string; days: DayDto[]; summary: { employeeId: string; name: string; days: number; units: number; late: number; missing: number }[]; canAdjust: boolean; all: boolean }
const shift = (m: string, n: number) => { const [y, mo] = m.split('-').map(Number), d = new Date(Date.UTC(y, mo - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const getPos = () => new Promise<GeolocationPosition>((res, rej) => (navigator.geolocation ? navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }) : rej(new Error('no-geo'))));

export default function AttendanceView() {
  const [t, setT] = useState<Today | null>(null), [noEmp, setNoEmp] = useState<string | null>(null), [m, setM] = useState<string>(''), [data, setData] = useState<Month | null>(null), [emp, setEmp] = useState<string>(''), [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false), [msg, setMsg] = useState<string | null>(null);
  const loadToday = useCallback(() => api<Today>('/api/attendance/today').then(r => { setT(r); setNoEmp(null); }).catch(e => setNoEmp(errMsg(e, 'Không tải được chấm công.'))), []);
  const loadMonth = useCallback((mm: string, e: string) => api<Month>(`/api/attendance/month?month=${mm}${e ? `&employeeId=${e}` : ''}`).then(r => { setData(r); if (!mm) setM(r.month); }).catch(x => setErr(errMsg(x, 'Không tải được bảng công.'))), []);
  useEffect(() => { loadToday(); }, [loadToday]);
  useEffect(() => { loadMonth(m, emp); }, [m, emp, loadMonth]);
  useEffect(() => { if (data && !m) setM(data.month); }, [data, m]);
  async function punch(type: 'in' | 'out') {
    if (busy) return; setBusy(true); setErr(null); setMsg(null);
    try {
      let p: GeolocationPosition;
      try { p = await getPos(); } catch { throw new Error('Không lấy được vị trí. Hãy bật định vị (GPS) và cho phép trình duyệt truy cập vị trí rồi thử lại.'); }
      const r = await api<{ at: string }>('/api/attendance/punch', { method: 'POST', json: { type, lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy } });
      setMsg(`${type === 'in' ? 'Vào ca' : 'Ra ca'} thành công lúc ${r.at}.`); await Promise.all([loadToday(), loadMonth(m, emp)]);
    } catch (x) { setErr(x instanceof Error && !('status' in x) && x.message.startsWith('Không lấy') ? x.message : errMsg(x, 'Chấm công không thành công.')); } finally { setBusy(false); }
  }
  async function adjust(d: DayDto) {
    const u = window.prompt(`Ngày công ngày ${d.date} (0, 0.5 hoặc 1):`, String(d.units)); if (u == null) return;
    const note = window.prompt('Lý do sửa công:', d.note || ''); if (!note) return;
    try { await api(`/api/attendance/day/${d.id}`, { method: 'PATCH', json: { units: Number(u.replace(',', '.')), note } }); await loadMonth(m, emp); } catch (x) { setErr(errMsg(x, 'Không sửa được công.')); }
  }
  const day = t?.day, rows = data?.days ?? [], priv = data?.all ?? false;
  const total = rows.reduce((s, d) => s + d.units, 0);
  return (<div className="mx-auto max-w-5xl space-y-4"><div><h1 className="text-2xl font-bold text-slate-900">Chấm công</h1><p className="text-sm text-slate-500">Ghi giờ vào / ra bằng định vị GPS và giờ chuẩn của máy chủ.</p></div>
    {err && <Alert>{err}</Alert>}{msg && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{msg}</p>}
    {noEmp ? <ErrorBanner>{noEmp}</ErrorBanner> : t && <section className={`${panel} overflow-hidden`}>
      <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-4 text-white"><div className="text-xs text-blue-100">Hôm nay · {t.date.split('-').reverse().join('/')}</div><div className="text-lg font-bold">{t.name}</div></div>
      <div className="grid gap-4 p-5 sm:grid-cols-[1fr_auto] sm:items-center"><div className="space-y-1 text-sm text-slate-600"><div>Vào ca: <b className="text-slate-900">{day?.checkIn ? vnTime(day.checkIn.at) : '—'}</b>{day && day.lateMinutes > 0 && <span className="ml-2 text-xs text-amber-600">đi trễ {day.lateMinutes} phút</span>}</div>
        <div>Ra ca: <b className="text-slate-900">{day?.checkOut ? vnTime(day.checkOut.at) : '—'}</b>{day?.checkOut && <span className="ml-2 text-xs text-slate-500">{day.hours} giờ · {day.units} công</span>}</div>
        <div className="flex items-center gap-1 text-xs text-slate-400"><MapPin size={12} />{t.office ? `Chỉ chấm công trong bán kính ${t.radiusM} m quanh công ty` : 'Chưa giới hạn vị trí (vẫn lưu tọa độ)'} · ca {t.workStart}–{t.workEnd}</div></div>
        <div className="flex gap-2">
          <button onClick={() => punch('in')} disabled={busy || !!day?.checkIn} className="flex h-11 items-center gap-2 rounded-lg bg-emerald-600 px-5 text-sm font-semibold text-white disabled:opacity-40">{busy ? <Loader2 size={16} className="animate-spin" /> : <LogIn size={16} />}Vào ca</button>
          <button onClick={() => punch('out')} disabled={busy || !day?.checkIn || !!day?.checkOut} className="flex h-11 items-center gap-2 rounded-lg bg-slate-800 px-5 text-sm font-semibold text-white disabled:opacity-40"><LogOut size={16} />Ra ca</button></div></div></section>}
    <section className={`${panel} p-5`}><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-semibold text-slate-900">Bảng công tháng {m.split('-').reverse().join('/')}</h2>
      <div className="flex items-center gap-1"><button className={ghostBtn} onClick={() => setM(shift(m, -1))} aria-label="Tháng trước"><ChevronLeft size={15} /></button><button className={ghostBtn} onClick={() => setM(shift(m, 1))} aria-label="Tháng sau"><ChevronRight size={15} /></button></div></div>
      {priv && !emp && data && <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-slate-100 text-left text-xs text-slate-500"><th className="py-2">Nhân viên</th><th>Ngày có mặt</th><th>Tổng công</th><th>Lần đi trễ</th><th>Thiếu ra ca</th></tr></thead>
        <tbody>{data.summary.map(s => <tr key={s.employeeId} onClick={() => setEmp(s.employeeId)} className="cursor-pointer border-b border-slate-50 hover:bg-slate-50"><td className="py-2 font-medium text-blue-700">{s.name || s.employeeId}</td><td>{s.days}</td><td className="font-semibold">{s.units}</td><td>{s.late}</td><td className={s.missing ? 'text-red-600' : ''}>{s.missing}</td></tr>)}
          {data.summary.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-slate-400">Chưa có dữ liệu chấm công trong tháng.</td></tr>}</tbody></table></div>}
      {(emp || !priv) && <div>{emp && <button className="mb-2 text-sm text-blue-600 hover:underline" onClick={() => setEmp('')}>← Tất cả nhân viên</button>}
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-slate-100 text-left text-xs text-slate-500"><th className="py-2">Ngày</th><th>Vào</th><th>Ra</th><th>Giờ</th><th>Công</th><th>Ghi chú</th>{data?.canAdjust && <th />}</tr></thead>
          <tbody>{rows.map(d => <tr key={d.id} className="border-b border-slate-50"><td className="py-2">{d.date.split('-').reverse().join('/')}</td><td>{d.checkIn ? vnTime(d.checkIn.at) : '—'}{d.lateMinutes > 0 && <span className="ml-1 text-xs text-amber-600">(+{d.lateMinutes}p)</span>}</td><td>{d.checkOut ? vnTime(d.checkOut.at) : <span className="text-red-500">thiếu</span>}</td><td>{d.hours || '—'}</td><td className="font-semibold">{d.units}</td><td className="text-xs text-slate-500">{d.adjusted ? `Đã sửa: ${d.note}` : ''}</td>{data?.canAdjust && <td><button className="text-xs text-blue-600 hover:underline" onClick={() => adjust(d)}>Sửa</button></td>}</tr>)}
            {rows.length === 0 && <tr><td colSpan={7} className="p-6 text-center text-slate-400">Chưa có dữ liệu trong tháng.</td></tr>}</tbody></table></div>
        <p className="mt-3 text-sm text-slate-600">Tổng ngày công: <b className="text-slate-900">{total}</b></p></div>}
    </section></div>);
}
