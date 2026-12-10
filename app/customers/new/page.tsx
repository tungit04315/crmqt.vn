import CustomerForm from '@/components/customers/CustomerForm';
import FreshOnVisit from '@/components/ui/FreshOnVisit';
export default function NewCustomer() {
  return <div className="space-y-4"><h1 className="text-2xl font-bold text-slate-900">Thêm khách hàng</h1><FreshOnVisit><CustomerForm /></FreshOnVisit></div>;
}
