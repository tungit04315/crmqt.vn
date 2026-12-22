import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import EmployeeEditClient from '@/components/hr/EmployeeEditClient';
import FreshOnVisit from '@/components/ui/FreshOnVisit';

export const instant = false;
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <div className="mx-auto max-w-6xl space-y-5"><div><Link href={`/hr/${id}`} className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline"><ArrowLeft size={14} />Hồ sơ nhân sự</Link>
    <h1 className="mt-2 text-2xl font-bold text-slate-900">Sửa hồ sơ nhân sự</h1></div><FreshOnVisit><EmployeeEditClient id={id} /></FreshOnVisit></div>;
}
