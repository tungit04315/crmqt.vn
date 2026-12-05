'use client';
// Trang Tổng quan — số liệu THẬT từ /api/dashboard (theo kỳ chọn bằng lịch + phòng ban). Mọi phần tính toán nằm ở máy chủ.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { DashAlert, DashStat, FeedItem, Ranked, RevenuePoint, Slice, Upcoming } from '@/lib/dashboard-build';
import DateRangePicker, { type PeriodValue } from '@/components/ui/DateRangePicker';
import { ErrorBanner, Skeleton, selectCls } from '@/components/ui/kit';
import { Alerts, Donut, Feed, Pipeline, RankList, RevenueChart, Stats, UpcomingList } from '@/components/dashboard/Live';
import type { PeriodKey } from '@/lib/reports/period';

interface Data {
  range: { from: string; to: string }; generatedAt: string; stats: DashStat[]; revenue: RevenuePoint[] | null; services: Ranked[] | null;
  tasks: { slices: Slice[]; total: number; completionPct: number | null } | null; pipeline: { name: string; value: number; color: string }[] | null;
  topEmployees: Ranked[] | null; topCustomers: Ranked[] | null; feed: FeedItem[]; alerts: DashAlert[]; upcoming: Upcoming[] | null;
  partial: boolean; failed: string[]; options: { departments: { id: string; name: string }[] }; can: { any: boolean };
}
const qs = (v: PeriodValue, dep: string) => new URLSearchParams({ period: v.period, ...(v.period === 'custom' ? { from: v.from!, to: v.to! } : {}), ...(dep ? { departmentId: dep } : {}) }).toString();
const read = (): PeriodValue => {
  try { const p = new URLSearchParams(window.location.search), k = p.get('period') as PeriodKey | null; if (k === 'custom' && p.get('from') && p.get('to')) return { period: 'custom', from: p.get('from')!, to: p.get('to')! }; if (k) return { period: k }; } catch { /* bỏ qua */ }
  return { period: 'thisMonth' };
};

export default function Page() {
  const [v, setV] = useState<PeriodValue>({ period: 'thisMonth' }), [dep, setDep] = useState('');
  const [data, setData] = useState<Data | null>(null), [err, setErr] = useState(''), [loading, setLoading] = useState(true), [nowMs, setNow] = useState(0);
  const seq = useRef(0), ready = useRef(false);
  useEffect(() => { setV(read()); setNow(Date.now()); ready.current = true; }, []);
  const load = useCallback(async (value: PeriodValue, d: string) => {
    const id = ++seq.current; setLoading(true); setErr('');
    try { const r = await api<Data>(`/api/dashboard?${qs(value, d)}`); if (id === seq.current) { setData(r); setNow(Date.now()); } }
    catch (e) { if (id === seq.current) setErr(e instanceof ApiError ? e.message : 'Không tải được dữ liệu tổng quan.'); }
    finally { if (id === seq.current) setLoading(false); }
  }, []);
  useEffect(() => { if (ready.current && nowMs) void load(v, dep); }, [v, dep, load, nowMs > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  const change = (nv: PeriodValue) => { setV(nv); try { window.history.replaceState(null, '', `?${qs(nv, '')}`); } catch { /* bỏ qua */ } };
  const first = loading && !data;
  return (<div className="space-y-4">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-2xl font-bold text-slate-900">Dashboard – Trung tâm điều hành</h1>
        <p className="text-sm text-slate-500">Số liệu thực tế của doanh nghiệp{data ? ` · cập nhật ${new Date(data.generatedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}` : ''}.</p></div>
      <div className="flex flex-wrap items-center gap-2">
        {nowMs > 0 && <DateRangePicker value={v} onChange={change} nowMs={nowMs} />}
        <select aria-label="Phòng ban" className={selectCls} value={dep} onChange={e => setDep(e.target.value)}>
          <option value="">Tất cả phòng ban</option>{data?.options.departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
      </div></div>
    {err && <ErrorBanner>{err}</ErrorBanner>}
    {data?.partial && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">Dữ liệu lớn: một số nguồn chỉ hiển thị các bản ghi mới nhất nên con số có thể thấp hơn thực tế.</p>}
    {!!data?.failed.length && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">Một số mục chưa tải được và đã được ẩn. Vui lòng tải lại trang.</p>}
    {first ? (<><div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-[104px]" />)}</div>
      <div className="grid gap-4 xl:grid-cols-12"><Skeleton className="h-[300px] xl:col-span-6" /><Skeleton className="h-[300px] xl:col-span-3" /><Skeleton className="h-[300px] xl:col-span-3" /></div></>) : data && (
      <div className={`space-y-4 transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
        {!data.can.any ? <ErrorBanner>Vai trò của bạn chưa được cấp quyền xem số liệu tổng quan.</ErrorBanner> : <Stats stats={data.stats} />}
        <div className="grid gap-4 xl:grid-cols-12">
          <div className="xl:col-span-6"><RevenueChart data={data.revenue} /></div>
          <div className="xl:col-span-3"><Donut title="Cơ cấu doanh số theo loại hợp đồng" data={data.services} unit="vnd" href="/reports/sales" /></div>
          <div className="xl:col-span-3 xl:row-span-2"><Feed items={data.feed} nowMs={nowMs} /></div>
          <div className="xl:col-span-6"><RankList title="Top nhân viên kinh doanh" rows={data.topEmployees} href="/reports/sales" valueLabel="Doanh số ký mới" /></div>
          <div className="xl:col-span-3"><RankList title="Top khách hàng" rows={data.topCustomers} href="/reports/sales" valueLabel="Giá trị ký mới" /></div>
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Donut title="Công việc theo trạng thái" data={data.tasks?.slices ?? null} total={data.tasks?.total} centre={data.tasks?.completionPct == null ? undefined : `${data.tasks.completionPct}%`} unit="int" href="/reports/tasks" />
          <Pipeline data={data.pipeline} />
          <Alerts alerts={data.alerts} hasAny={data.can.any} />
          <UpcomingList items={data.upcoming} />
        </div>
      </div>)}
  </div>);
}
