import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import ItemForm from '@/components/catalog/ItemForm';
import FreshOnVisit from '@/components/ui/FreshOnVisit';

export default async function NewItem({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type } = await searchParams, t = type === 'service' ? 'service' : 'product';
  return <div className="mx-auto max-w-6xl space-y-5">
    <div><Link href="/products" className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline"><ArrowLeft size={14} />Danh sách sản phẩm & dịch vụ</Link>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">{t === 'product' ? 'Thêm sản phẩm' : 'Thêm dịch vụ'}</h1>
      <p className="text-sm text-slate-500">{t === 'product' ? 'Khai báo sản phẩm bán ra: nhóm, đơn vị, giá và thuế.' : 'Khai báo dịch vụ cung cấp cho khách: nhóm, đơn vị, giá và thuế.'}</p></div>
    <FreshOnVisit><ItemForm type={t} /></FreshOnVisit></div>;
}
