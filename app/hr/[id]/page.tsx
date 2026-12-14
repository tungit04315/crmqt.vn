import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import EmployeeDetailClient from '@/components/hr/EmployeeDetailClient';

export const instant = false;
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <div className="mx-auto max-w-6xl space-y-4"><Link href="/hr" className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline"><ArrowLeft size={14} />Danh sách nhân sự</Link><EmployeeDetailClient id={id} /></div>;
}
