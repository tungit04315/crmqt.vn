import OpportunityForm from '@/components/opportunities/OpportunityForm';
import FreshOnVisit from '@/components/ui/FreshOnVisit';

export default async function NewOpportunity({ searchParams }: { searchParams: Promise<{ customerId?: string }> }) {
  const { customerId } = await searchParams;
  return <div className="space-y-4"><h1 className="text-2xl font-bold text-slate-900">Tạo cơ hội bán hàng</h1><FreshOnVisit><OpportunityForm defaultCustomerId={customerId} /></FreshOnVisit></div>;
}
