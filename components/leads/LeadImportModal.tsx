'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Copy, FileUp, Loader2, XCircle } from 'lucide-react';
import { api } from '@/lib/api';
import { BATCH, COLUMNS, MAX_FILE_BYTES, checkRow, parseCsv, reportCsv, rowsFrom, templateCsv, type LeadRow, type RowResult } from '@/lib/lead-import-core';
import { isZip, readXlsx } from '@/lib/xlsx-core';
import { newRequestId } from '@/components/ui/form';
import { Modal } from '@/components/ui/Modal';

const save = (name: string, csv: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
export const downloadTemplate = () => save('mau-nhap-lead.csv', templateCsv());
type Phase = 'pick' | 'preview' | 'running' | 'done';
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

export default function LeadImportModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [phase, setPhase] = useState<Phase>('pick'), [file, setFile] = useState<{ name: string } | null>(null), [err, setErr] = useState<string | null>(null);
  const [rows, setRows] = useState<{ line: number; data: LeadRow }[]>([]), [dup, setDup] = useState<'skip' | 'import'>('skip');
  const [res, setRes] = useState<RowResult[]>([]), [total, setTotal] = useState(0), [stopped, setStopped] = useState<'cancel' | 'net' | null>(null), [unsent, setUnsent] = useState(0);
  const cancel = useRef(false), importId = useRef(newRequestId().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40)), imported = useRef(false);
  const pre = useMemo(() => rows.map(r => ({ r, c: checkRow(r.data) })), [rows]), localErrors = pre.filter(x => !x.c.ok);
  const cnt = { created: res.filter(r => r.status === 'created').length, duplicate: res.filter(r => r.status === 'duplicate').length, error: res.filter(r => r.status === 'error').length };
  const pct = total ? Math.round(res.length * 100 / total) : 0, problems = res.filter(r => r.status !== 'created' || r.message);
  useEffect(() => { if (phase !== 'running') return; const h = (e: BeforeUnloadEvent) => { e.preventDefault(); }; window.addEventListener('beforeunload', h); return () => window.removeEventListener('beforeunload', h); }, [phase]);

  async function pick(f: File | undefined, count = 1) {
    if (!f) return; setErr(null);
    if (count > 1) return setErr('Chỉ nhập được một file mỗi lần. Hãy kéo thả từng file.');
    if (f.size > MAX_FILE_BYTES) return setErr('File quá lớn (tối đa 5 MB). Hãy chia nhỏ file.');
    const buf = new Uint8Array(await f.arrayBuffer()); let table: string[][];
    if (isZip(buf)) { try { table = await readXlsx(buf); } catch (e) { return setErr(e instanceof Error ? e.message : 'Không đọc được file Excel.'); } }
    else if (/\.xlsx$/i.test(f.name)) return setErr('Không đọc được file Excel này (có thể bị hỏng). Hãy mở lại bằng Excel và lưu thành .xlsx hoặc CSV UTF-8.');
    else if (/\.xls$/i.test(f.name) || (buf[0] === 0xd0 && buf[1] === 0xcf)) return setErr('File Excel cũ (.xls) chưa được hỗ trợ. Hãy mở bằng Excel → Lưu thành → "Excel Workbook (.xlsx)" hoặc "CSV UTF-8".');
    else { const text = new TextDecoder('utf-8').decode(buf); if (text.includes('\uFFFD')) return setErr('File không phải mã hóa UTF-8 nên bị lỗi chữ tiếng Việt. Hãy lưu lại ở dạng "CSV UTF-8" hoặc dùng file .xlsx.'); table = parseCsv(text); }
    const r = rowsFrom(table); if (r.error) return setErr(r.error);
    setFile({ name: f.name }); setRows(r.rows); setPhase('preview');
  }
  const [drag, setDrag] = useState(false);
  useEffect(() => { if (phase !== 'pick') return; const stop = (e: DragEvent) => e.preventDefault(); window.addEventListener('dragover', stop); window.addEventListener('drop', stop); return () => { window.removeEventListener('dragover', stop); window.removeEventListener('drop', stop); }; }, [phase]); // thả file ra ngoài khung không làm trình duyệt mở file
  async function start() {
    cancel.current = false; setPhase('running'); setStopped(null); setUnsent(0);
    const local: RowResult[] = pre.filter(x => !x.c.ok).map(x => ({ line: x.r.line, status: 'error' as const, name: x.r.data.name.slice(0, 150), message: (x.c as { error: string }).error }));
    const send = pre.filter(x => x.c.ok).map(x => x.r); setTotal(rows.length); setRes(local);
    for (let i = 0; i < send.length; i += BATCH) {
      if (cancel.current) { setStopped('cancel'); setUnsent(send.length - i); break; }
      const part = send.slice(i, i + BATCH); let out: RowResult[] | null = null;
      for (let t = 0; t < 3 && !out; t++) { // gửi lại cùng lô khi mất mạng: máy chủ nhận biết lô trùng nên không tạo Lead hai lần
        try { out = (await api<{ results: RowResult[] }>('/api/leads/import', { method: 'POST', json: { importId: importId.current, fileName: file?.name ?? '', total: rows.length, onDuplicate: dup, rows: part } })).results; }
        catch (e) { const st = (e as { status?: number })?.status; if (st && st >= 400 && st < 500 && st !== 429) { out = part.map(p => ({ line: p.line, status: 'error' as const, name: p.data.name.slice(0, 150), message: (e as Error).message })); } else await sleep(1000 * (t + 1)); }
      }
      if (!out) { setStopped('net'); setUnsent(send.length - i); break; }
      imported.current = true; setRes(prev => [...prev, ...out!]);
    }
    setPhase('done');
  }
  const close = () => { if (phase === 'running') return; if (imported.current) onDone(); onClose(); };
  const bar = (cls: string) => <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full transition-all duration-300 ${cls}`} style={{ width: `${pct}%` }} /></div>;
  const stat = (l: string, n: number, c: string, I: typeof CheckCircle2) => <div className={`flex items-center gap-2 rounded-xl border p-3 ${c}`}><I size={18} /><div><div className="text-lg font-bold leading-none">{n}</div><div className="text-xs">{l}</div></div></div>;
  return (<Modal title="Nhập Lead từ file Excel / CSV" onClose={close} wide><div className="space-y-4">
    {phase === 'pick' && <>
      <div onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragEnter={e => { e.preventDefault(); setDrag(true); }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrag(false); }} onDrop={e => { e.preventDefault(); setDrag(false); void pick(e.dataTransfer.files[0], e.dataTransfer.files.length); }}
        className={`rounded-xl border-2 border-dashed p-8 text-center transition ${drag ? 'border-blue-500 bg-blue-50' : 'border-slate-200'}`}><FileUp className={`mx-auto mb-2 ${drag ? 'text-blue-600' : 'text-blue-500'}`} size={32} />
        <p className="mb-3 text-sm font-medium text-slate-700">{drag ? 'Thả file vào đây' : 'Kéo thả file vào khung này'}</p>
        <label className="cursor-pointer rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">hoặc chọn file từ máy<input type="file" accept=".csv,.txt,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" onChange={e => { void pick(e.target.files?.[0]); e.target.value = ''; }} /></label>
        <p className="mt-3 text-xs text-slate-500">Nhận file <b>.xlsx</b> (Excel) và <b>.csv</b>. Tối đa 5.000 dòng / 5 MB, đọc sheet đầu tiên. Dòng đầu là tiêu đề cột. Bắt buộc có <b>Tên</b> (tên công ty hoặc người liên hệ) và <b>Số điện thoại hoặc Email</b>.</p></div>
      <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600"><b>Các cột nhận diện được:</b> {COLUMNS.map(c => c.label).join(' · ')}. <button className="ml-1 font-medium text-blue-600 hover:underline" onClick={downloadTemplate}>Tải file mẫu (CSV)</button></div>
      {err && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-600">{err}</p>}</>}
    {phase === 'preview' && <>
      <p className="text-sm text-slate-600">File <b>{file?.name}</b>: <b>{rows.length}</b> dòng dữ liệu — <b className="text-emerald-600">{rows.length - localErrors.length}</b> dòng hợp lệ, <b className="text-red-600">{localErrors.length}</b> dòng lỗi (sẽ bị bỏ qua).</p>
      {localErrors.length > 0 && <div className="max-h-40 overflow-y-auto rounded-xl border border-red-100 bg-red-50/50 p-3 text-xs">{localErrors.slice(0, 30).map(x => <div key={x.r.line}>Dòng {x.r.line}: {(x.c as { error: string }).error}</div>)}{localErrors.length > 30 && <div className="mt-1 text-slate-500">… và {localErrors.length - 30} dòng lỗi khác (xem báo cáo sau khi nhập).</div>}</div>}
      <fieldset className="space-y-2 text-sm"><legend className="mb-1 text-xs font-semibold text-slate-700">Khi gặp Lead / khách hàng trùng số điện thoại hoặc email</legend>
        <label className="flex items-start gap-2"><input type="radio" checked={dup === 'skip'} onChange={() => setDup('skip')} className="mt-1" /><span><b>Bỏ qua dòng trùng</b> (khuyến nghị) — dòng trùng được liệt kê trong báo cáo.</span></label>
        <label className="flex items-start gap-2"><input type="radio" checked={dup === 'import'} onChange={() => setDup('import')} className="mt-1" /><span><b>Vẫn nhập</b> dòng trùng (có ghi chú trong báo cáo).</span></label></fieldset>
      <div className="flex justify-end gap-2"><button className="h-9 rounded-lg border border-slate-200 px-4 text-sm" onClick={() => { setPhase('pick'); setRows([]); }}>Chọn file khác</button>
        <button disabled={rows.length === localErrors.length} onClick={start} className="h-9 rounded-lg bg-blue-600 px-5 text-sm font-medium text-white disabled:opacity-50">Bắt đầu nhập {rows.length - localErrors.length} dòng</button></div></>}
    {(phase === 'running' || phase === 'done') && <>
      <div><div className="mb-1 flex items-center justify-between text-sm"><span className="flex items-center gap-2 font-medium text-slate-800">{phase === 'running' ? <><Loader2 size={16} className="animate-spin text-blue-600" />Đang nhập… vui lòng không đóng trang</> : stopped ? <><AlertTriangle size={16} className="text-amber-600" />Đã dừng</> : <><CheckCircle2 size={16} className="text-emerald-600" />Hoàn tất</>}</span><b>{pct}%</b></div>
        {bar(phase === 'done' && !stopped ? 'bg-emerald-500' : stopped ? 'bg-amber-500' : 'bg-blue-600')}<div className="mt-1 text-xs text-slate-500">{res.length}/{total} dòng đã xử lý</div></div>
      <div className="grid grid-cols-3 gap-3">{stat('Thành công', cnt.created, 'border-emerald-200 bg-emerald-50 text-emerald-700', CheckCircle2)}{stat('Trùng thông tin', cnt.duplicate, 'border-amber-200 bg-amber-50 text-amber-700', Copy)}{stat('Lỗi dữ liệu', cnt.error, 'border-red-200 bg-red-50 text-red-700', XCircle)}</div>
      {stopped && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{stopped === 'cancel' ? 'Bạn đã dừng nhập.' : 'Đã dừng do mất kết nối.'} Còn {unsent} dòng chưa được gửi. Các dòng đã xử lý vẫn được lưu; bạn có thể nhập lại file (dòng đã nhập sẽ được báo là trùng).</p>}
      <div><div className="mb-1 text-xs font-semibold text-slate-700">Dòng cần chú ý ({problems.length})</div>
        <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200">{problems.length === 0 ? <p className="p-4 text-center text-sm text-slate-400">Chưa có dòng nào lỗi hoặc trùng.</p> :
          <table className="w-full text-xs"><thead className="sticky top-0 bg-slate-50 text-left text-slate-500"><tr><th className="p-2">Dòng</th><th>Tên</th><th>Kết quả</th><th>Chi tiết</th></tr></thead>
            <tbody>{[...problems].reverse().slice(0, 300).map(p => <tr key={p.line} className="border-t border-slate-100 align-top"><td className="p-2">{p.line}</td><td className="max-w-[140px] truncate">{p.name}</td>
              <td><span className={`rounded-full px-2 py-0.5 ${p.status === 'error' ? 'bg-red-50 text-red-600' : p.status === 'duplicate' ? 'bg-amber-50 text-amber-700' : 'bg-blue-50 text-blue-600'}`}>{p.status === 'error' ? 'Lỗi' : p.status === 'duplicate' ? 'Trùng' : 'Đã nhập'}</span></td><td className="pr-2 text-slate-600">{p.message}</td></tr>)}</tbody></table>}</div></div>
      <div className="flex flex-wrap justify-end gap-2">
        {phase === 'running' ? <button className="h-9 rounded-lg border border-red-200 px-4 text-sm text-red-600" onClick={() => { cancel.current = true; }}>Dừng sau lô hiện tại</button> : <>
          {problems.length > 0 && <button className="h-9 rounded-lg border border-slate-200 px-4 text-sm" onClick={() => save('bao-cao-nhap-lead.csv', reportCsv([...res].sort((a, b) => a.line - b.line)))}>Tải báo cáo chi tiết</button>}
          <button className="h-9 rounded-lg bg-blue-600 px-5 text-sm font-medium text-white" onClick={close}>Đóng</button></>}</div></>}
  </div></Modal>);
}
