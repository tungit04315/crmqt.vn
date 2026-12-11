'use client';
// Các khối của trang Tổng quan — chỉ HIỂN THỊ dữ liệu thật do /api/dashboard trả về; không tự tính lại chỉ số.
import type { ReactNode } from 'react';
import Link from 'next/link';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, ArrowRight, CalendarClock, CheckCircle2, FileSignature, HandCoins, UserPlus, Wallet, Users, Target, ListChecks, Briefcase } from 'lucide-react';
import { compactVnd } from '@/components/reports/format';
import { Delta, panel, StatCard as KitStat, type Tone } from '@/components/ui/kit';
import type { DashAlert, DashStat, FeedItem, Ranked, RevenuePoint, Slice, Upcoming } from '@/lib/dashboard-build';

const COLORS = ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4', '#64748b'];
const money = (n: number) => compactVnd(n);
const shortName = (n: string) => (/^\d{4}-\d{2}-\d{2}$/.test(n) ? `${n.slice(8)}/${n.slice(5, 7)}` : /^\d{4}-\d{2}$/.test(n) ? `T${Number(n.slice(5))}/${n.slice(2, 4)}` : n);
const fullName = (n: string) => (/^\d{4}-\d{2}-\d{2}$/.test(n) ? `${n.slice(8)}/${n.slice(5, 7)}/${n.slice(0, 4)}` : /^\d{4}-\d{2}$/.test(n) ? `Tháng ${Number(n.slice(5))}/${n.slice(0, 4)}` : n);

export function Card({ title, right, children, className = '' }: { title: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return (<section className={`${panel} flex h-full flex-col p-4 ${className}`}>
    <div className="mb-3 flex items-center justify-between gap-2"><h3 className="text-[15px] font-semibold text-slate-900">{title}</h3>{right}</div>
    <div className="min-h-0 flex-1">{children}</div></section>);
}
export const Empty = ({ children = 'Chưa có dữ liệu trong kỳ này.' }: { children?: ReactNode }) => <div className="grid h-full min-h-[120px] place-items-center rounded-xl bg-slate-50 px-3 text-center text-xs text-slate-400">{children}</div>;
export const NoAccess = () => <Empty>Vai trò của bạn không có quyền xem mục này.</Empty>;
const More = ({ href, t = 'Xem chi tiết' }: { href: string; t?: string }) => <Link href={href} className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline">{t}<ArrowRight size={12} /></Link>;

const STAT_VIEW: Record<string, { tone: Tone; icon: ReactNode }> = {
  'sales.signed': { tone: 'blue', icon: <FileSignature size={16} /> }, 'receivables.collected': { tone: 'green', icon: <HandCoins size={16} /> },
  'receivables.outstanding': { tone: 'amber', icon: <Wallet size={16} /> }, 'customers.new': { tone: 'violet', icon: <Users size={16} /> },
  'opportunities.openValue': { tone: 'blue', icon: <Target size={16} /> }, 'tasks.overdue': { tone: 'red', icon: <ListChecks size={16} /> },
};
export function Stats({ stats }: { stats: DashStat[] }) {
  if (!stats.length) return null;
  return (<div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">{stats.map(s => {
    const v = STAT_VIEW[s.key] ?? { tone: 'slate' as Tone, icon: <Briefcase size={16} /> };
    return (<Link key={s.key} href={s.href} className="block focus-visible:outline-none">
      <KitStat label={s.label} hint={s.def} tone={v.tone} icon={v.icon}
        value={s.value === null ? '—' : s.format === 'vnd' ? money(s.value) : s.format === 'pct' ? `${s.value}%` : s.value.toLocaleString('vi-VN')}
        delta={s.basis === 'period' ? s.growth : null} sub={s.basis === 'snapshot' ? 'Tại thời điểm hiện tại' : s.growth === null ? 'Chưa có kỳ trước để so sánh' : 'so với kỳ trước'} />
    </Link>);
  })}</div>);
}
export { Delta };

const tip = { fontSize: 12, borderRadius: 10, border: '1px solid #e2e8f0' };
export function RevenueChart({ data }: { data: RevenuePoint[] | null }) {
  const any = data?.some(d => d.signed || d.collected);
  return (<Card title="Doanh số ký mới & tiền đã thu" right={<span className="flex gap-3 text-[11px] text-slate-500"><i className="mr-1 inline-block h-2 w-2 rounded-full bg-blue-600" />Doanh số ký mới<i className="mr-1 ml-2 inline-block h-2 w-2 rounded-full bg-emerald-500" />Tiền đã thu</span>}>
    {!data ? <NoAccess /> : !any ? <Empty /> : (<div className="h-[240px]"><ResponsiveContainer><AreaChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
      <defs>{[['gs', '#2563eb'], ['gc', '#10b981']].map(([id, c]) => <linearGradient key={id} id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={c} stopOpacity={0.22} /><stop offset="100%" stopColor={c} stopOpacity={0} /></linearGradient>)}</defs>
      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
      <XAxis dataKey="name" tickFormatter={shortName} tick={{ fontSize: 10 }} tickLine={false} minTickGap={16} />
      <YAxis tick={{ fontSize: 10 }} tickFormatter={v => money(Number(v)).replace(' ₫', '')} axisLine={false} tickLine={false} width={64} />
      <Tooltip labelFormatter={l => fullName(String(l))} formatter={(v, n) => [money(Number(v)), String(n)]} contentStyle={tip} />
      <Area type="monotone" dataKey="signed" name="Doanh số ký mới" stroke="#2563eb" strokeWidth={2} fill="url(#gs)" dot={false} />
      <Area type="monotone" dataKey="collected" name="Tiền đã thu" stroke="#10b981" strokeWidth={2} fill="url(#gc)" dot={false} />
    </AreaChart></ResponsiveContainer></div>)}</Card>);
}

export function Donut({ title, data, total, centre, unit, href }: { title: string; data: Slice[] | null; total?: number; centre?: string; unit: 'vnd' | 'int'; href?: string }) {
  const sum = total ?? data?.reduce((s, x) => s + x.value, 0) ?? 0, fmt = (n: number) => (unit === 'vnd' ? money(n) : n.toLocaleString('vi-VN'));
  return (<Card title={title} right={href ? <More href={href} /> : undefined}>
    {!data ? <NoAccess /> : !sum ? <Empty /> : (<div className="flex flex-col items-center gap-3 sm:flex-row">
      <div className="relative h-[150px] w-[150px] shrink-0"><ResponsiveContainer><PieChart><Pie data={data} dataKey="value" nameKey="name" innerRadius={48} outerRadius={70} paddingAngle={2} stroke="none">
        {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip formatter={(v, n) => [fmt(Number(v)), String(n)]} contentStyle={tip} /></PieChart></ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center"><div><b className="block text-lg text-slate-900">{centre ?? fmt(sum)}</b><span className="text-[10px] text-slate-400">{centre ? 'hoàn thành' : 'tổng'}</span></div></div></div>
      <ul className="w-full min-w-0 space-y-1.5 text-xs">{data.map((d, i) => (<li key={d.name} className="flex items-center gap-2"><i className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: COLORS[i % COLORS.length] }} />
        <span className="min-w-0 flex-1 truncate text-slate-600" title={d.name}>{d.name}</span><b className="tabular-nums text-slate-900">{fmt(d.value)}</b></li>))}</ul></div>)}</Card>);
}

export function RankList({ title, rows, href, valueLabel }: { title: string; rows: Ranked[] | null; href: string; valueLabel: string }) {
  return (<Card title={title} right={<More href={href} />}>{!rows ? <NoAccess /> : !rows.length ? <Empty /> : (<ol className="space-y-3">{rows.map((r, i) => (
    <li key={r.name} className="text-xs"><div className="flex items-center gap-2"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-blue-50 text-[11px] font-semibold text-blue-700">{i + 1}</span>
      <span className="min-w-0 flex-1 truncate font-medium text-slate-800" title={r.name}>{r.name}</span><b className="tabular-nums text-slate-900" title={valueLabel}>{money(r.value)}</b><span className="w-12 text-right tabular-nums text-slate-500">{r.share}%</span></div>
      <div className="ml-8 mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-500" style={{ width: `${Math.min(100, r.share)}%` }} /></div></li>))}</ol>)}</Card>);
}

export function Pipeline({ data }: { data: { name: string; value: number; color: string }[] | null }) {
  const any = data?.some(d => d.value > 0);
  return (<Card title="Pipeline theo giai đoạn" right={<More href="/reports/opportunities" />}>{!data ? <NoAccess /> : !any ? <Empty>Chưa có cơ hội đang mở.</Empty> : (
    <div style={{ height: Math.max(160, data.length * 34) }}><ResponsiveContainer><BarChart data={data} layout="vertical" margin={{ left: 0, right: 12 }}>
      <XAxis type="number" hide /><YAxis type="category" dataKey="name" width={92} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
      <Tooltip formatter={v => [money(Number(v)), 'Giá trị đang mở']} cursor={{ fill: '#f1f5f9' }} contentStyle={tip} />
      <Bar dataKey="value" fill="#2563eb" radius={[0, 4, 4, 0]} barSize={16}>{data.map(d => <Cell key={d.name} fill={d.color} />)}</Bar></BarChart></ResponsiveContainer></div>)}</Card>);
}

const FEED_ICON = { customer: UserPlus, contract: FileSignature, payment: HandCoins, task: CheckCircle2 } as const;
const FEED_TONE = {
  customer: { chip: 'Khách hàng', icon: 'bg-violet-100 text-violet-600 ring-violet-200', label: 'text-violet-600', hover: 'hover:bg-violet-50/60' },
  contract: { chip: 'Hợp đồng', icon: 'bg-blue-100 text-blue-600 ring-blue-200', label: 'text-blue-600', hover: 'hover:bg-blue-50/60' },
  payment: { chip: 'Thu tiền', icon: 'bg-amber-100 text-amber-600 ring-amber-200', label: 'text-amber-600', hover: 'hover:bg-amber-50/60' },
  task: { chip: 'Công việc', icon: 'bg-emerald-100 text-emerald-600 ring-emerald-200', label: 'text-emerald-600', hover: 'hover:bg-emerald-50/60' },
} as const;
const ago = (iso: string, nowMs: number) => { const m = Math.max(0, Math.round((nowMs - Date.parse(iso)) / 60000)); return m < 60 ? `${m} phút trước` : m < 1440 ? `${Math.floor(m / 60)} giờ trước` : `${Math.floor(m / 1440)} ngày trước`; };
export function Feed({ items, nowMs }: { items: FeedItem[]; nowMs: number }) {
  return (<Card title="Hoạt động trong kỳ">{!items.length ? <Empty /> : (<ul className="space-y-3.5">{items.map((f, i) => {
    const I = FEED_ICON[f.kind], t = FEED_TONE[f.kind], body = (<><span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ring-1 ${t.icon}`}><I size={15} /></span>
      <span className="min-w-0 flex-1"><span className={`block text-[10px] font-semibold uppercase tracking-wide ${t.label}`}>{t.chip}</span><span className="block text-xs text-slate-700">{f.text}</span></span><span className="whitespace-nowrap text-[10px] text-slate-400">{ago(f.at, nowMs)}</span></>);
    return <li key={i}>{f.href ? <Link href={f.href} className={`flex items-center gap-3 rounded-lg ${t.hover}`}>{body}</Link> : <div className="flex items-center gap-3">{body}</div>}</li>;
  })}</ul>)}</Card>);
}

const LEVEL = { danger: 'border-red-200 bg-red-50 text-red-800', warning: 'border-amber-200 bg-amber-50 text-amber-800', info: 'border-blue-200 bg-blue-50 text-blue-800' } as const;
export function Alerts({ alerts, hasAny }: { alerts: DashAlert[]; hasAny: boolean }) {
  return (<Card title="Cảnh báo quan trọng">{!hasAny ? <NoAccess /> : !alerts.length ? <Empty><span className="flex items-center gap-1.5 text-emerald-600"><CheckCircle2 size={16} />Không có cảnh báo nào cần xử lý.</span></Empty> : (
    <ul className="space-y-2">{alerts.map(a => (<li key={a.text}><Link href={a.href} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${LEVEL[a.level]}`}><AlertTriangle size={14} className="shrink-0" /><span className="flex-1">{a.text}</span><ArrowRight size={12} /></Link></li>))}</ul>)}</Card>);
}

export function UpcomingList({ items }: { items: Upcoming[] | null }) {
  return (<Card title="Công việc sắp tới hạn" right={<More href="/tasks" t="Xem tất cả" />}>{!items ? <NoAccess /> : !items.length ? <Empty>Không có công việc nào sắp đến hạn.</Empty> : (
    <ul className="space-y-2.5">{items.map(t => (<li key={t.id}><Link href={t.href} className="flex items-start gap-2.5 rounded-lg p-1 hover:bg-slate-50">
      <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg ${t.overdue ? 'bg-red-50 text-red-600' : 'bg-blue-50 text-blue-600'}`}><CalendarClock size={14} /></span>
      <span className="min-w-0 flex-1 text-xs"><b className="block truncate text-slate-800">{t.title}</b><span className="text-slate-500">{t.customerName || t.ownerName || '—'}</span></span>
      <span className={`whitespace-nowrap text-[11px] font-medium ${t.overdue ? 'text-red-600' : 'text-slate-500'}`}>{t.overdue ? 'Quá hạn ' : ''}{new Date(t.deadline).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' })}</span></Link></li>))}</ul>)}</Card>);
}
