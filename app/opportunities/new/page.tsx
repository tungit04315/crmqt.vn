import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import OpportunityForm from '@/components/opportunities/OpportunityForm';
import FreshOnVisit from '@/components/ui/FreshOnVisit';

export default async function NewOpportunity({ searchParams }: { searchParams: Promise<{ customerId?: string }> }) {
  const { customerId } = await searchParams;
  return <div className="mx-auto max-w-6xl space-y-5">
    <div><Link href="/opportunities/pipeline" className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline"><ArrowLeft size={14} />Sales Pipeline</Link>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">Tạo cơ hội bán hàng</h1>
      <p className="text-sm text-slate-500">Ghi nhận một cơ hội mới: khách hàng, giá trị dự kiến và xác suất thành công để theo dõi trên pipeline.</p></div>
    <FreshOnVisit><OpportunityForm defaultCustomerId={customerId} /></FreshOnVisit></div>;
}
