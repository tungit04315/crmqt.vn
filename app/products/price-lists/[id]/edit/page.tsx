'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import PriceListForm from '@/components/pricelist/PriceListForm';
import FreshOnVisit from '@/components/ui/FreshOnVisit';
import { Denied, useApiData } from '@/components/catalog/shared';
import type { PriceListDetail } from '@/types/price-list';

export default function EditPriceList() {
  const { id } = useParams<{ id: string }>(); const { data: d, err, denied } = useApiData<PriceListDetail>(`/api/catalog/price-lists/${id}`);
  if (denied) return <Denied />;
  if (err && !d) return <p className="text-sm text-red-500">{err}</p>;
  if (!d) return <p className="text-sm text-slate-500">Đang tải…</p>;
  if (!d.can.edit) return <Denied message="Bạn không có quyền chỉnh sửa bảng giá." />;
  return <div className="mx-auto max-w-6xl space-y-5"><div><Link href={`/products/price-lists/${id}`} className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline"><ArrowLeft size={14} />Quay lại chi tiết</Link>
    <h1 className="mt-2 text-2xl font-bold text-slate-900">Chỉnh sửa {d.list.code}</h1><p className="text-sm text-slate-500">{d.list.name}</p></div><FreshOnVisit><PriceListForm initial={d.list} /></FreshOnVisit></div>;
}
