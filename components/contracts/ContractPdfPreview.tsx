'use client';
import { useEffect, useRef, useState } from 'react';
import { Download, Loader2, Printer, X } from 'lucide-react';
import { fetchPdfBlob } from '@/lib/api';
import { notify } from '@/components/ui/notify';

/** Xem trước PDF hợp đồng (do máy chủ dựng từ nội dung đã lưu) trong cửa sổ toàn màn hình trước khi gửi khách ký. Tải về dùng đúng Blob đang xem. */
export default function ContractPdfPreview({ path, fileName, title, note, onClose, init }: { init?: { method?: string; json?: unknown }; path: string; fileName: string; title: string; note?: string; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  const blobRef = useRef<Blob | null>(null); const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    let alive = true, made: string | null = null;
    fetchPdfBlob(path, init).then(b => { if (!alive) return; blobRef.current = b; made = URL.createObjectURL(b); setUrl(made); })
      .catch(e => { if (alive) setErr(e instanceof Error && e.message ? e.message : 'Không tạo được bản xem trước.'); });
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [path]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, [onClose]);

  function download() {
    if (!blobRef.current) return;
    const u = URL.createObjectURL(blobRef.current), a = document.createElement('a');
    a.href = u; a.download = fileName; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 10_000);
    notify.success('Đã tải PDF hợp đồng.', 'Tải PDF thành công');
  }
  function print() { try { frame.current?.contentWindow?.focus(); frame.current?.contentWindow?.print(); } catch { notify.error('Không in được từ cửa sổ xem trước. Hãy tải về rồi in.', 'In thất bại'); } }
  const b = 'inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium disabled:opacity-50';

  return (<div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[100] flex flex-col bg-slate-900/80 backdrop-blur-sm">
    <div className="flex flex-wrap items-center gap-2 border-b border-slate-700 bg-slate-900 px-4 py-2.5 text-white">
      <div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold">{title}</div>{note && <div className="text-[11px] text-amber-300">{note}</div>}</div>
      <button onClick={print} disabled={!url} className={`${b} border border-slate-600 hover:bg-slate-800`}><Printer size={15} />In</button>
      <button onClick={download} disabled={!url} className={`${b} bg-blue-600 hover:bg-blue-700`}><Download size={15} />Tải về</button>
      <button onClick={onClose} aria-label="Đóng" className={`${b} border border-slate-600 hover:bg-slate-800`}><X size={16} />Đóng</button>
    </div>
    <div className="relative flex-1 bg-slate-700">
      {!url && !err && <div className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-slate-200"><Loader2 size={18} className="animate-spin" />Đang tạo bản xem trước…</div>}
      {err && <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-red-200">{err}</div>}
      {url && <iframe ref={frame} src={url} title={title} className="h-full w-full border-0 bg-white" />}
    </div>
  </div>);
}
