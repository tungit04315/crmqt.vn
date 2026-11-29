'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Building2, ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, FileSpreadsheet, FileText, Info, Search, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { reportsForRole } from '@/lib/reports/registry';
import { ErrorBanner, PageHeader, Pills, Skeleton, StatCard, ghostBtn, panel, selectCls } from '@/components/ui/kit';
import OptionFilter from '@/components/ui/OptionFilter';
import { iconOf } from './ReportIcons';
import { showCard, showPrev } from './format';
import { api, ApiError, download } from '@/lib/api';
import { saveReportXlsx } from '@/lib/reports/xlsx-client';
import { PERIOD_KEYS, PERIOD_LABEL, type PeriodKey } from '@/lib/reports/period';
import { fmtValue } from '@/lib/reports/export';
import { matchTag } from '@/lib/reports/tags';
import type { ReportEnvelope } from '@/lib/server/reports';
import ReportChart from './ReportCharts';

const PAGE = 15;
const QUICK: { value: PeriodKey; label: string }[] = [{ value: 'thisMonth', label: 'Tháng này' }, { value: 'thisQuarter', label: 'Quý này' }, { value: 'thisYear', label: 'Năm nay' }];
const sel = selectCls;
const msg = (e: unknown) => (e instanceof ApiError ? e.message : 'Không tải được báo cáo. Vui lòng thử lại.');

export default function ReportView() {
  const { key } = useParams<{ key: string }>();
  const [period, setPeriod] = useState<PeriodKey>('thisMonth'), [from, setFrom] = useState(''), [to, setTo] = useState('');
  const [owner, setOwner] = useState(''), [dept, setDept] = useState(''), [cus, setCus] = useState('');
  const [env, setEnv] = useState<ReportEnvelope | null>(null), [err, setErr] = useState<string | null>(null), [loading, setLoading] = useState(true), [exporting, setExporting] = useState('');
  const [tag, setTag] = useState(''), [tagLabel, setTagLabel] = useState(''), [q, setQ] = useState(''), [sort, setSort] = useState<{ k: string; dir: 1 | -1 } | null>(null), [page, setPage] = useState(0);
  const [opts, setOpts] = useState<ReportEnvelope['options']>({ owners: [], departments: [], customers: [] });
  const seq = useRef(0);

  const qs = useCallback((extra: Record<string, string> = {}) => {
    const p = new URLSearchParams({ period, ...(period === 'custom' ? { from, to } : {}), ...(owner ? { ownerUid: owner } : {}), ...(dept ? { departmentId: dept } : {}), ...(cus ? { customerId: cus } : {}), ...extra });
    return p.toString();
  }, [period, from, to, owner, dept, cus]);
  const customOk = period !== 'custom' || (!!from && !!to && from <= to);

  useEffect(() => {
    if (!customOk) return; const n = ++seq.current; setLoading(true); setErr(null);
    api<ReportEnvelope>(`/api/reports/${key}?${qs()}`).then(r => { if (n === seq.current) { setEnv(r); setOpts(r.options); setPage(0); } }).catch(e => { if (n === seq.current) setErr(msg(e)); }).finally(() => { if (n === seq.current) setLoading(false); });
  }, [key, qs, customOk]);

  const pick = (t: string, label: string) => { setTag(t); setTagLabel(label); setPage(0); };
  const rep = env?.report;
  const rows = useMemo(() => {
    if (!rep) return [];
    const needle = q.trim().toLowerCase();
    let r = rep.rows.filter(x => matchTag(x.tags, tag) && (!needle || Object.values(x.cells).some(v => String(v ?? '').toLowerCase().includes(needle))));
    if (sort) r = [...r].sort((a, b) => { const x = a.cells[sort.k] ?? '', y = b.cells[sort.k] ?? ''; return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'vi')) * sort.dir; });
    return r;
  }, [rep, tag, q, sort]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE)), cur = Math.min(page, pages - 1), view = rows.slice(cur * PAGE, cur * PAGE + PAGE);

  async function exportAs(format: 'csv' | 'xlsx' | 'pdf') {
    setExporting(format); setErr(null);
    try {
      const path = `/api/reports/${key}/export?${qs({ format, ...(tag ? { tag } : {}) })}`;
      if (format === 'xlsx') { const r = await api<{ filename: string; matrix: string[][]; numeric: boolean[] }>(path); await saveReportXlsx(r.matrix, r.numeric, r.filename); }
      else await download(path, `bao-cao-${key}.${format}`);
    } catch (e) { setErr(msg(e)); } finally { setExporting(''); }
  }

  const { profile } = useAuth(), mine = profile ? reportsForRole(profile.role) : [], Icon = iconOf(String(key));
  const quick = QUICK.some(q => q.value === period) ? period : ('' as PeriodKey);
  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader icon={<Icon size={22} />} crumbs={[{ label: 'Báo cáo & Phân tích', href: '/reports' }, { label: rep?.title ?? '…' }]} title={rep?.title ?? 'Báo cáo'} subtitle={rep?.description}
        actions={env?.can.export ? <div className="flex gap-2" role="group" aria-label="Xuất báo cáo">
          {(['xlsx', 'csv', 'pdf'] as const).map(f => <button key={f} disabled={!!exporting || loading || !rep} onClick={() => exportAs(f)} className={ghostBtn}>{f === 'pdf' ? <FileText size={14} /> : f === 'xlsx' ? <FileSpreadsheet size={14} /> : <Download size={14} />}{exporting === f ? 'Đang xuất…' : f === 'xlsx' ? 'Excel' : f.toUpperCase()}</button>)}</div> : undefined} />

      {mine.length > 1 && <nav aria-label="Chuyển nhanh giữa các báo cáo" className="-mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 pb-1">
        <Link href="/reports" className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[13px] font-medium text-slate-600 hover:border-blue-300 hover:text-blue-700">Tổng quan</Link>
        {mine.map(r => { const I = iconOf(r.key), on = r.key === key; return <Link key={r.key} href={`/reports/${r.key}`} aria-current={on ? 'page' : undefined} className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-medium transition ${on ? 'border-blue-600 bg-blue-600 text-white shadow-sm' : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700'}`}><I size={13} />{r.title.replace(/^Báo cáo /, '')}</Link>; })}</nav>}

      <div className={`${panel} mb-5 flex flex-wrap items-center gap-2 p-3`} role="search" aria-label="Bộ lọc báo cáo">
        <Pills label="Kỳ nhanh" value={quick} options={QUICK} onChange={v => { setPeriod(v); pick('', ''); }} />
        <select className={sel} value={period} onChange={e => { setPeriod(e.target.value as PeriodKey); pick('', ''); }} aria-label="Kỳ báo cáo">{PERIOD_KEYS.map(k => <option key={k} value={k}>{PERIOD_LABEL[k]}</option>)}</select>
        {period === 'custom' && <><input type="date" className={sel} value={from} onChange={e => setFrom(e.target.value)} aria-label="Từ ngày" /><span className="text-slate-400">→</span><input type="date" className={sel} value={to} onChange={e => setTo(e.target.value)} aria-label="Đến ngày" /></>}
        {opts.departments.length > 0 && <select className={sel} value={dept} onChange={e => setDept(e.target.value)} aria-label="Phòng ban"><option value="">Tất cả phòng ban</option>{opts.departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select>}
        {opts.owners.length > 0 && <select className={sel} value={owner} onChange={e => setOwner(e.target.value)} aria-label="Nhân viên"><option value="">Tất cả nhân viên</option>{opts.owners.map(o => <option key={o.uid} value={o.uid}>{o.name}</option>)}</select>}
        {opts.customers.length > 0 && <OptionFilter value={cus} options={opts.customers} onChange={v => { setCus(v); pick('', ''); }} icon={<Building2 size={14} className="shrink-0" />} allLabel="Tất cả khách hàng" placeholder="Tìm khách hàng…" ariaLabel="Lọc theo khách hàng" />}
        {(owner || dept || cus || period !== 'thisMonth') && <button onClick={() => { setOwner(''); setDept(''); setCus(''); setPeriod('thisMonth'); pick('', ''); }} className="h-9 rounded-lg px-3 text-sm font-medium text-blue-700 hover:bg-blue-50">Xóa bộ lọc</button>}
        {rep && <span className="ml-auto text-xs text-slate-500">{fmtValue(rep.range.from, 'date')} – {fmtValue(rep.range.to, 'date')} <span className="text-slate-300">·</span> so với {fmtValue(rep.prev.from, 'date')} – {fmtValue(rep.prev.to, 'date')}</span>}
      </div>
      {period === 'custom' && !customOk && <p className="mb-4 text-sm text-amber-700" role="alert">Chọn đủ “Từ ngày” và “Đến ngày” (từ ngày phải trước hoặc bằng đến ngày).</p>}
      {err && <div className="mb-4"><ErrorBanner>{err}</ErrorBanner></div>}
      {rep?.partial && <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800" role="status">Dữ liệu nguồn rất lớn: báo cáo chỉ gồm các bản ghi mới nhất nên số liệu có thể chưa đầy đủ.</p>}

      {loading && !rep ? <div className="space-y-4" role="status" aria-label="Đang tải báo cáo"><div className="grid grid-cols-2 gap-4 xl:grid-cols-4">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-[112px]" />)}</div><div className="grid gap-4 lg:grid-cols-2">{[0, 1].map(i => <Skeleton key={i} className="h-[280px]" />)}</div></div> : rep && <div className={`space-y-5 transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {rep.cards.map(c => <StatCard key={c.key} label={c.label} value={showCard(c)} delta={c.growth} hint={`${c.def}\n(${c.basis === 'period' ? 'Tính theo kỳ đã chọn' : 'Tại thời điểm xem, không phụ thuộc kỳ'})`}
            sub={showPrev(c) ? `kỳ trước ${showPrev(c)}` : c.basis === 'period' ? 'Theo kỳ' : 'Hiện tại'} active={tag !== '' && tag === c.tag && tagLabel === c.label} onClick={c.tag !== undefined ? () => pick(c.tag!, c.label) : undefined}
            icon={<Info size={14} />} tone={c.basis === 'period' ? 'blue' : 'slate'} />)}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">{rep.charts.map(ch => <ReportChart key={ch.key} chart={ch} onPick={pick} />)}</div>

        <section className={panel} aria-label="Dữ liệu nguồn">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-4">
            <div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-semibold text-slate-900">Dữ liệu nguồn <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">{rows.length.toLocaleString('vi-VN')}</span></h2>
              {tag && <button onClick={() => pick('', '')} className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100">Đang lọc: {tagLabel || tag}<X size={12} /></button>}</div>
            <div className="relative"><Search size={14} className="absolute left-3 top-3 text-slate-400" /><input value={q} onChange={e => { setQ(e.target.value); setPage(0); }} placeholder="Tìm trong kết quả…" aria-label="Tìm trong kết quả" className={`${sel} h-10 w-60 pl-9`} /></div></div>
          {rows.length === 0 ? <p className="p-10 text-center text-sm text-slate-500">Không có dữ liệu phù hợp với bộ lọc hiện tại.</p> :
            <div className="max-h-[560px] overflow-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="sticky top-0 z-10 bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr>
              {rep.columns.map(c => <th key={c.key} scope="col" className={`px-4 py-3 font-semibold ${c.format === 'vnd' || c.format === 'int' ? 'text-right' : ''}`}><button onClick={() => setSort(s => (s?.k === c.key ? (s.dir === 1 ? { k: c.key, dir: -1 } : null) : { k: c.key, dir: 1 }))} className="inline-flex items-center gap-1 uppercase hover:text-slate-800">{c.label}{sort?.k === c.key && (sort.dir === 1 ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}</button></th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">{view.map((r, i) => <tr key={i} className="transition hover:bg-blue-50/40">
                {rep.columns.map((c, j) => { const v = fmtValue(r.cells[c.key], c.format), right = c.format === 'vnd' || c.format === 'int';
                  return <td key={c.key} className={`px-4 py-3 ${right ? 'text-right tabular-nums' : ''}`}>{j === 0 && r.href ? <Link href={r.href} className="font-medium text-blue-700 hover:underline">{v || '—'}</Link> : c.key === 'status' && v ? <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">{v}</span> : v || '—'}</td>; })}</tr>)}</tbody></table></div>}
          {rows.length > PAGE && <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500"><span>Trang {cur + 1}/{pages} · {rows.length.toLocaleString('vi-VN')} dòng</span>
            <div className="flex gap-1"><button disabled={cur === 0} onClick={() => setPage(cur - 1)} aria-label="Trang trước" className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 disabled:opacity-40"><ChevronLeft size={14} /></button>
              <button disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)} aria-label="Trang sau" className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 disabled:opacity-40"><ChevronRight size={14} /></button></div></div>}
        </section>
        {rep.notes.length > 0 && <aside className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-600" aria-label="Ghi chú"><p className="mb-1 font-semibold text-slate-700">Ghi chú về số liệu</p><ul className="list-disc space-y-0.5 pl-4">{rep.notes.map((n, i) => <li key={i}>{n}</li>)}</ul></aside>}
      </div>}
    </div>
  );
}
