import { Suspense } from 'react';
import CustomContractForm from '@/components/contracts/CustomContractForm';
import FreshOnVisit from '@/components/ui/FreshOnVisit';
export const instant = false;
async function Form({ params, searchParams }: { params: Promise<{ templateId: string }>; searchParams: Promise<{ quotationId?: string }> }) {
  const { templateId } = await params, { quotationId } = await searchParams;
  return <FreshOnVisit><CustomContractForm mode="create" templateId={templateId} quotationId={quotationId} /></FreshOnVisit>;
}
export default function Page(props: { params: Promise<{ templateId: string }>; searchParams: Promise<{ quotationId?: string }> }) { return <Suspense fallback={<p className="text-sm text-slate-500">Đang tải…</p>}><Form {...props} /></Suspense>; }
