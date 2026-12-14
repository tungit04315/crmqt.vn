import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import PriceListForm from '@/components/pricelist/PriceListForm';
import FreshOnVisit from '@/components/ui/FreshOnVisit';

export default function NewPriceList() {
  return <div className="mx-auto max-w-6xl space-y-5">
    <div><Link href="/products/price-lists" className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline"><ArrowLeft size={14} />Danh sách bảng giá</Link>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">Tạo bảng giá</h1>
      <p className="text-sm text-slate-500">Khai báo thông tin, thời gian hiệu lực và nhóm khách áp dụng. Sau khi lưu, bạn nhập giá cho từng sản phẩm / dịch vụ.</p></div>
    <FreshOnVisit><PriceListForm /></FreshOnVisit></div>;
}
