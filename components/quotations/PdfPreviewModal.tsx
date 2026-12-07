'use client';
import { useEffect, useRef, useState } from 'react';
import { Download, Loader2, Printer, X } from 'lucide-react';
import { notify } from '@/components/ui/notify';
import type { QuotationDetail } from '@/types/quotation';

/** Xem trước PDF báo giá trong cửa sổ toàn màn hình (iframe) trước khi tải về / in. Dùng chung một Blob nên bản tải về giống hệt bản xem trước. */
export default function PdfPreviewModal({ detail, onClose }: { detail: QuotationDetail; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null); const [failed, setFailed] = useState(false);
  const blobRef = useRef<Blob | null>(null); const frame = useRef<HTMLIFrameElement>(null);
  const code = detail.quotation.code, draft = detail.quotation.status === 'draft';

  useEffect(() => {
    let alive = true, made: string | null = null;
    (async () => {
      try {
        const { buildQuotationPdfBlob } = await import('@/lib/quotation-pdf-client');
        const b = await buildQuotationPdfBlob(detail);
        if (!alive) return;
        blobRef.current = b; made = URL.createObjectURL(b); setUrl(made);
      } catch { if (alive) setFailed(true); }
    })();
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [detail]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, [onClose]);

  async function download() {
    if (!blobRef.current) return;
    const { saveBlob } = await import('@/lib/quotation-pdf-client');
    saveBlob(blobRef.current, `${code}.pdf`); notify.success('Đã tải file PDF báo giá.', 'Tải về thành công');
  }
  function print() { try { frame.current?.contentWindow?.focus(); frame.current?.contentWindow?.print(); } catch { notify.error('Không in được từ cửa sổ xem trước. Hãy tải về rồi in.', 'In thất bại'); } }
  const b = 'inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium disabled:opacity-50';

  return (<div role="dialog" aria-modal="true" aria-label={`Xem trước báo giá ${code}`} className="fixed inset-0 z-[100] flex flex-col bg-slate-900/80 backdrop-blur-sm">
    <div className="flex flex-wrap items-center gap-2 border-b border-slate-700 bg-slate-900 px-4 py-2.5 text-white">
      <div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold">Xem trước báo giá {code}</div>
        {draft && <div className="text-[11px] text-amber-300">Bản nháp: chưa phát hành chính thức. Hãy “Gửi khách hàng” trước khi gửi file này cho khách.</div>}</div>
      <button onClick={print} disabled={!url} className={`${b} border border-slate-600 hover:bg-slate-800`}><Printer size={15} />In</button>
      <button onClick={download} disabled={!url} className={`${b} bg-blue-600 hover:bg-blue-700`}><Download size={15} />Tải về</button>
      <button onClick={onClose} aria-label="Đóng" className={`${b} border border-slate-600 hover:bg-slate-800`}><X size={16} />Đóng</button>
    </div>
    <div className="relative flex-1 bg-slate-700">
      {!url && !failed && <div className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-slate-200"><Loader2 size={18} className="animate-spin" />Đang tạo bản xem trước…</div>}
      {failed && <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-red-200">Không tạo được bản xem trước. Vui lòng đóng và thử lại.</div>}
      {url && <iframe ref={frame} src={url} title={`Báo giá ${code}`} className="h-full w-full border-0 bg-white" />}
    </div>
  </div>);
}
