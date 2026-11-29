'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Area, AreaChart, ResponsiveContainer, Tooltip } from 'recharts';
import { ArrowRight, BarChart3, Clock, Hourglass, Search } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { PERIOD_KEYS, PERIOD_LABEL, type PeriodKey } from '@/lib/reports/period';
import { fmtValue } from '@/lib/reports/export';
import type { Card, Fmt } from '@/lib/reports/types';
import { Delta, ErrorBanner, PageHeader, Skeleton, StatCard, panel, selectCls, toneOf } from '@/components/ui/kit';
import { iconOf, REPORT_TONE } from './ReportIcons';
import { showCard, showPrev } from './format';

interface Item { key: string; group: string; menu: string; title: string; description: string; ok: boolean; error?: string; partial?: boolean; cards?: Card[]; spark?: { title: string; unit: Fmt; data: { name: string; value: number }[] } | null }
interface Overview { range: { from: string; to: string }; prev: { from: string; to: string }; items: Item[]; pending: { menu: string; title: string; reason: string }[]; can: { export: boolean } }
interface Recent { recent: { id: string; reportKey: string; format: string; rows: number; at: string | null }[] }
const PERIODS = PERIOD_KEYS.filter(k => k !== 'custom');
const HERO: [string, string, 'blue' | 'green' | 'amber' | 'red' | 'violet'][] = [['sales', 'signed', 'green'], ['receivables', 'collected', 'blue'], ['receivables', 'outstanding', 'amber'], ['receivables', 'overdue', 'red'], ['opportunities', 'openValue', 'violet'], ['customers', 'new', 'blue']];
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('vi-VN') : '');

function Spark({ data, unit, id }: { data: { name: string; value: number }[]; unit: Fmt; id: string }) {
  if (!data.length || data.every(d => d.value === 0)) return <div className="grid h-14 place-items-center rounded-lg bg-slate-50 text-[11px] text-slate-400">Chưa có dữ liệu trong kỳ</div>;
  return (
    <div className="h-14" aria-hidden><ResponsiveContainer><AreaChart data={data} margin={{ top: 4, bottom: 0, left: 0, right: 0 }}>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2563eb" stopOpacity={0.28} /><stop offset="100%" stopColor="#2563eb" stopOpacity={0} /></linearGradient></defs>
      <Tooltip formatter={v => fmtValue(Number(v), unit)} labelStyle={{ fontSize: 11 }} contentStyle={{ fontSize: 11, borderRadius: 8 }} />
      <Area type="monotone" dataKey="value" stroke="#2563eb" strokeWidth={2} fill={`url(#${id})`} dot={false} /></AreaChart></ResponsiveContainer></div>
  );
}

export default function ReportCenter() {
  const [period, setPeriod] = useState<PeriodKey>('thisMonth'), [data, setData] = useState<Overview | null>(null), [recent, setRecent] = useState<Recent['recent']>([]), [err, setErr] = useState<string | null>(null), [loading, setLoading] = useState(true), [q, setQ] = useState('');
  useEffect(() => { let live = true; setLoading(true); setErr(null);
    api<Overview>(`/api/reports/overview?period=${period}`).then(d => { if (live) setData(d); }).catch(e => { if (live) setErr(e instanceof ApiError ? e.message : 'Không tải được tổng quan báo cáo.'); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; }; }, [period]);
  useEffect(() => { api<Recent>('/api/reports').then(r => setRecent(r.recent)).catch(() => undefined); }, []);
  const items = useMemo(() => (data?.items ?? []).filter(d => !q || `${d.title} ${d.description}`.toLowerCase().includes(q.toLowerCase())), [data, q]);
  const groups = [...new Set(items.map(d => d.group))];
  const hero = useMemo(() => HERO.flatMap(([rk, ck, tone]) => { const it = data?.items.find(i => i.key === rk), c = it?.cards?.find(x => x.key === ck); return it && c ? [{ it, c, tone }] : []; }).slice(0, 4), [data]);
  const title = (k: string) => data?.items.find(d => d.key === k)?.title ?? k;
  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader icon={<BarChart3 size={22} />} title="Báo cáo & Phân tích" subtitle={data ? `Kỳ ${fmtValue(data.range.from, 'date')} – ${fmtValue(data.range.to, 'date')} · so với ${fmtValue(data.prev.from, 'date')} – ${fmtValue(data.prev.to, 'date')}` : 'Tổng quan nhanh các báo cáo bạn được xem'}
        actions={<>
          <div className="relative"><Search size={14} className="absolute left-3 top-3 text-slate-400" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Tìm báo cáo…" aria-label="Tìm báo cáo" className={`${selectCls} h-10 w-52 pl-9`} /></div>
          <select aria-label="Kỳ báo cáo" value={period} onChange={e => setPeriod(e.target.value as PeriodKey)} className={`${selectCls} h-10`}>{PERIODS.map(k => <option key={k} value={k}>{PERIOD_LABEL[k]}</option>)}</select></>} />
      {err && <ErrorBanner>{err}</ErrorBanner>}
      {loading && !data && <div className="space-y-5" role="status" aria-label="Đang tải"><div className="grid grid-cols-2 gap-4 xl:grid-cols-4">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-[112px]" />)}</div><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-[220px]" />)}</div></div>}
      {data && <div className={`space-y-7 transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
        {hero.length > 0 && !q && <section aria-label="Chỉ số nổi bật" className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {hero.map(({ it, c, tone }) => <StatCard key={`${it.key}.${c.key}`} label={c.label} tone={tone} icon={(() => { const I = iconOf(it.key); return <I size={16} />; })()} value={showCard(c)} delta={c.growth} sub={showPrev(c) ? `kỳ trước ${showPrev(c)}` : c.basis === 'snapshot' ? 'Tại thời điểm xem' : undefined} hint={c.def} />)}</section>}
        {groups.length === 0 && <p className={`${panel} p-10 text-center text-sm text-slate-500`}>{q ? 'Không tìm thấy báo cáo phù hợp.' : 'Vai trò của bạn chưa được cấp quyền xem báo cáo nào.'}</p>}
        {groups.map(g => <section key={g} aria-label={g}>
          <h2 className="mb-3 text-[13px] font-semibold uppercase tracking-wide text-slate-500">{g}</h2>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{items.filter(d => d.group === g).map(d => { const I = iconOf(d.key), tone = REPORT_TONE[d.key] ?? 'blue';
            return (
              <Link key={d.key} href={`/reports/${d.key}`} className={`${panel} group flex flex-col p-5 transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50`}>
                <div className="flex items-center gap-3"><span className={`grid h-10 w-10 place-items-center rounded-xl ${toneOf(tone)}`}><I size={19} /></span>
                  <div className="min-w-0 flex-1"><div className="truncate font-semibold text-slate-900 group-hover:text-blue-700">{d.title}</div><div className="truncate text-xs text-slate-400">{d.menu}</div></div>
                  <ArrowRight size={16} className="text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-blue-600" /></div>
                {d.ok ? <>
                  <dl className="mt-4 grid grid-cols-3 gap-2">{d.cards?.map(c => <div key={c.key} className="min-w-0"><dt className="truncate text-[11px] text-slate-500" title={c.label}>{c.label}</dt><dd className="mt-0.5 truncate text-[17px] font-bold tabular-nums text-slate-900">{showCard(c)}</dd>{c.growth !== undefined && c.growth !== null && <Delta value={c.growth} />}</div>)}</dl>
                  <div className="mt-4 border-t border-slate-100 pt-3"><div className="mb-1 truncate text-[11px] text-slate-400">{d.spark?.title ?? d.description}</div>{d.spark ? <Spark data={d.spark.data} unit={d.spark.unit} id={`g-${d.key}`} /> : <p className="line-clamp-2 text-xs text-slate-500">{d.description}</p>}</div>
                  {d.partial && <p className="mt-2 text-[11px] text-amber-700">Dữ liệu lớn — số liệu có thể chưa đầy đủ.</p>}</> :
                  <p className="mt-4 rounded-lg bg-red-50 p-3 text-xs text-red-700">{d.error}</p>}
              </Link>); })}</div></section>)}
        {data.pending.length > 0 && !q && <section aria-label="Sắp có"><h2 className="mb-3 flex items-center gap-1.5 text-[13px] font-semibold uppercase tracking-wide text-slate-500"><Hourglass size={13} />Sắp có</h2>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">{data.pending.map(p => <div key={p.menu} className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-4"><div className="text-sm font-medium text-slate-700">{p.title}</div><p className="mt-0.5 text-xs text-slate-500">{p.reason}</p></div>)}</div></section>}
        {recent.length > 0 && !q && <section aria-label="Lịch sử xuất báo cáo"><h2 className="mb-3 flex items-center gap-1.5 text-[13px] font-semibold uppercase tracking-wide text-slate-500"><Clock size={13} />Xuất gần đây của bạn</h2>
          <ul className={`${panel} divide-y divide-slate-100 text-sm`}>{recent.map(r => <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"><span className="text-slate-700">{title(r.reportKey)} <span className="ml-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">{r.format.toUpperCase()}</span> · {r.rows} dòng</span><span className="text-xs text-slate-400">{when(r.at)}</span></li>)}</ul></section>}
      </div>}
    </div>
  );
}
