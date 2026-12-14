import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import EmployeeForm from '@/components/hr/EmployeeForm';
import FreshOnVisit from '@/components/ui/FreshOnVisit';

export const instant = false;
export default function Page() {
  return <div className="mx-auto max-w-6xl space-y-5"><div><Link href="/hr" className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline"><ArrowLeft size={14} />Danh sách nhân sự</Link>
    <h1 className="mt-2 text-2xl font-bold text-slate-900">Thêm hồ sơ nhân sự</h1><p className="text-sm text-slate-500">Tạo hồ sơ cho nhân viên hoặc cộng tác viên (không cần tài khoản CRM).</p></div>
    <FreshOnVisit><EmployeeForm /></FreshOnVisit></div>;
}
