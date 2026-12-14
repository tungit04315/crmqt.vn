import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import QuotationForm from '@/components/quotations/QuotationForm';
import FreshOnVisit from '@/components/ui/FreshOnVisit';

export const instant = false;
export default async function NewQuotation({ searchParams }: { searchParams: Promise<{ customerId?: string; opportunityId?: string }> }) {
  const { customerId, opportunityId } = await searchParams;
  return <div className="mx-auto max-w-6xl space-y-5">
    <div><Link href="/quotations" className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline"><ArrowLeft size={14} />Danh sách báo giá</Link>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">Tạo báo giá</h1>
      <p className="text-sm text-slate-500">Chọn khách hàng, thêm sản phẩm / dịch vụ và điều kiện. Báo giá được lưu ở trạng thái nháp để bạn xem lại trước khi gửi.</p></div>
    <FreshOnVisit><QuotationForm defaultCustomerId={customerId} defaultOpportunityId={opportunityId} /></FreshOnVisit></div>;
}
