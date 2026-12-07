import { buildQuotationDoc, detailToPdfData } from './quotation-pdf';
import type { QuotationDetail } from '@/types/quotation';

/** Dựng PDF báo giá thành Blob ngay trên trình duyệt. Dữ liệu (kể cả mọi số tiền) lấy từ API nên PDF luôn khớp với số liệu đã tính ở máy chủ. */
export async function buildQuotationPdfBlob(d: QuotationDetail): Promise<Blob> {
  const doc = buildQuotationDoc(detailToPdfData(d));
  // Nạp thư viện PDF khi cần (nặng ~2MB) để không làm chậm các trang khác
  // @ts-ignore pdfmake có thể chưa cài khai báo kiểu
  const mod = await import('pdfmake/build/pdfmake');
  // @ts-ignore
  const fonts = await import('pdfmake/build/vfs_fonts');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pdfMake = (mod as any).default ?? mod, vfs = (fonts as any).default ?? fonts;
  pdfMake.addVirtualFileSystem(vfs);
  return (await pdfMake.createPdf(doc).getBlob()) as Blob;
}

/** Lưu một Blob PDF về máy với tên cho trước (dùng chung cho nút Xuất PDF và nút Tải về trong cửa sổ xem trước). */
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Tạo và tải file PDF báo giá. */
export async function exportQuotationPdf(d: QuotationDetail) {
  saveBlob(await buildQuotationPdfBlob(d), `${d.quotation.code}.pdf`);
}
