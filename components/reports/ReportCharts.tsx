'use client';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fmtValue } from '@/lib/reports/export';
import type { Chart, ChartPoint, Fmt } from '@/lib/reports/types';

const COLORS = ['#2563eb', '#06b6d4', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#64748b', '#14b8a6', '#ec4899'];
const NAVY = '#2563eb', SKY = '#38bdf8';
const compact = (n: number, f: Fmt) => (f === 'vnd' ? (n >= 1e9 ? `${+(n / 1e9).toFixed(1)} tỷ` : n >= 1e6 ? `${+(n / 1e6).toFixed(1)} tr` : String(n)) : String(n));
const tick = { fontSize: 11, fill: '#64748b' };
const short = (s: string) => (s.length > 18 ? s.slice(0, 17) + '…' : s);
type ClickState = { activeLabel?: string | number } | undefined;

/** Biểu đồ: click vào cột/lát/điểm → `onPick(tag, nhãn)` để lọc bảng dữ liệu nguồn. */
export default function ReportChart({ chart, onPick }: { chart: Chart; onPick: (tag: string, label: string) => void }) {
  const { data, unit } = chart, [n1, n2] = chart.seriesNames ?? [chart.unit === 'vnd' ? 'Giá trị' : 'Số lượng', undefined];
  const empty = !data.length || data.every(d => d.value === 0 && !d.value2);
  const pick = (p?: ChartPoint) => { if (p?.tag !== undefined) onPick(p.tag, p.name); };
  const byLabel = (s: ClickState) => { const lbl = s?.activeLabel; if (lbl !== undefined) pick(data.find(d => d.name === String(lbl))); };
  const tip = (v: unknown) => fmtValue(typeof v === 'number' ? v : Number(v), unit);
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]" aria-label={chart.title}>
      <h3 className="mb-3 text-sm font-semibold text-slate-900">{chart.title}</h3>
      {empty ? <p className="grid h-[200px] place-items-center rounded-xl bg-slate-50 text-sm text-slate-400">Chưa có dữ liệu trong kỳ</p> :
        <div className="h-[220px]"><ResponsiveContainer>
          {chart.kind === 'donut' ? (
            <PieChart><Pie data={data} dataKey="value" nameKey="name" innerRadius={48} outerRadius={80} paddingAngle={2} onClick={(d: unknown) => pick((d as { payload?: ChartPoint })?.payload ?? (d as ChartPoint))}>
              {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} cursor="pointer" />)}</Pie>
              <Tooltip formatter={tip} contentStyle={{ fontSize: 12, borderRadius: 10, border: '1px solid #e2e8f0' }} /><Legend verticalAlign="bottom" iconType="circle" wrapperStyle={{ fontSize: 11 }} formatter={short} /></PieChart>
          ) : chart.kind === 'hbar' ? (
            <BarChart data={data} layout="vertical" margin={{ left: 8, right: 12 }}><CartesianGrid horizontal={false} stroke="#eef2f7" />
              <XAxis type="number" tick={tick} tickFormatter={v => compact(v, unit)} /><YAxis type="category" dataKey="name" width={110} tick={tick} tickFormatter={short} />
              <Tooltip formatter={tip} contentStyle={{ fontSize: 12, borderRadius: 10, border: '1px solid #e2e8f0' }} />{n2 && <Legend wrapperStyle={{ fontSize: 11 }} />}
              <Bar dataKey="value" name={n1} fill={NAVY} radius={[0, 3, 3, 0]} cursor="pointer" onClick={(d: unknown) => pick((d as { payload?: ChartPoint })?.payload)} />
              {n2 && <Bar dataKey="value2" name={n2} fill={SKY} radius={[0, 3, 3, 0]} cursor="pointer" onClick={(d: unknown) => pick((d as { payload?: ChartPoint })?.payload)} />}</BarChart>
          ) : chart.kind === 'line' ? (
            <LineChart data={data} onClick={byLabel as never}><CartesianGrid vertical={false} stroke="#eef2f7" /><XAxis dataKey="name" tick={tick} tickFormatter={s => String(s).slice(-5)} /><YAxis tick={tick} tickFormatter={v => compact(v, unit)} width={48} /><Tooltip formatter={tip} contentStyle={{ fontSize: 12, borderRadius: 10, border: '1px solid #e2e8f0' }} /><Line dataKey="value" name={n1} stroke={NAVY} strokeWidth={2} dot={false} /></LineChart>
          ) : chart.kind === 'area' ? (
            <AreaChart data={data} onClick={byLabel as never}><CartesianGrid vertical={false} stroke="#eef2f7" /><XAxis dataKey="name" tick={tick} tickFormatter={s => String(s).slice(-5)} /><YAxis tick={tick} tickFormatter={v => compact(v, unit)} width={48} allowDecimals={false} /><Tooltip formatter={tip} contentStyle={{ fontSize: 12, borderRadius: 10, border: '1px solid #e2e8f0' }} />
              {n2 && <Legend wrapperStyle={{ fontSize: 11 }} />}<Area dataKey="value" name={n1} stroke={NAVY} fill="#dbeafe" strokeWidth={2} />{n2 && <Area dataKey="value2" name={n2} stroke="#10b981" fill="#a7f3d0" strokeWidth={2} />}</AreaChart>
          ) : (
            <BarChart data={data} onClick={byLabel as never}><CartesianGrid vertical={false} stroke="#eef2f7" /><XAxis dataKey="name" tick={tick} tickFormatter={s => String(s).slice(-5)} /><YAxis tick={tick} tickFormatter={v => compact(v, unit)} width={48} allowDecimals={false} /><Tooltip formatter={tip} contentStyle={{ fontSize: 12, borderRadius: 10, border: '1px solid #e2e8f0' }} />
              {n2 && <Legend wrapperStyle={{ fontSize: 11 }} />}<Bar dataKey="value" name={n1} fill={NAVY} radius={[3, 3, 0, 0]} cursor="pointer" />{n2 && <Bar dataKey="value2" name={n2} fill={SKY} radius={[3, 3, 0, 0]} cursor="pointer" />}</BarChart>
          )}
        </ResponsiveContainer></div>}
    </section>
  );
}
