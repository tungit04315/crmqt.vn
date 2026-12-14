import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import DiscountForm from '@/components/pricing/DiscountForm';
import FreshOnVisit from '@/components/ui/FreshOnVisit';

export default function Page() {
  return <div className="mx-auto max-w-6xl space-y-5">
    <div><Link href="/products/discounts" className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline"><ArrowLeft size={14} />Danh sách chính sách chiết khấu</Link>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">Tạo chính sách chiết khấu</h1>
      <p className="text-sm text-slate-500">Thiết lập mức giảm theo phần trăm hoặc số tiền, thời gian hiệu lực và đối tượng áp dụng.</p></div>
    <FreshOnVisit><DiscountForm /></FreshOnVisit></div>;
}
