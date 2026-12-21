'use client';
import { useRef, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { notify } from '@/components/ui/notify';
import RichEditor from '@/components/training/RichEditor';
import { MAX_DESC_HTML, descHtml, looksLikeHtml, plainToHtml } from '@/lib/rich-text';

/** Soạn mô tả dòng hàng bằng trình soạn thảo kiểu Word; báo giá, xem chi tiết và PDF hiển thị đúng định dạng đã soạn. */
export default function DescriptionModal({ title, initial, onClose, onSave, max = MAX_DESC_HTML, placeholder, heading = 'Mô tả' }: { title: string; initial: string; onClose: () => void; onSave: (html: string) => void; max?: number; placeholder?: string; heading?: string }) {
  const [html, setHtml] = useState(initial), start = useRef(looksLikeHtml(initial) ? initial : plainToHtml(initial));
  const save = () => {
    const clean = descHtml(html); if (clean.length > max) { notify.warning(`Nội dung quá dài (${clean.length.toLocaleString('vi-VN')}/${max.toLocaleString('vi-VN')} ký tự định dạng). Hãy rút gọn.`, 'Nội dung quá dài', 4000); return; }
    onSave(clean); onClose();
  };
  return (<Modal title={`${heading}: ${title || 'dòng hàng'}`} onClose={onClose} wide>
    <div className="space-y-3">
      <RichEditor initialHtml={start.current} onChange={setHtml} compact maxChars={max} placeholder={placeholder ?? 'Nhập nội dung: gạch đầu dòng, in đậm, màu sắc… giống Word. Báo giá, hợp đồng và file PDF hiển thị đúng như bạn soạn.'} />
      <p className="text-xs text-slate-500">Trong file PDF chỉ dùng một kiểu phông; các định dạng khác (đậm, nghiêng, màu, cỡ chữ, danh sách, căn lề…) được giữ nguyên.</p>
      <div className="flex justify-end gap-2"><button type="button" onClick={onClose} className="h-10 rounded-lg border border-slate-200 px-4 text-sm text-slate-700 hover:bg-slate-50">Hủy</button>
        <button type="button" onClick={save} className="h-10 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-700">Lưu mô tả</button></div>
    </div></Modal>);
}
