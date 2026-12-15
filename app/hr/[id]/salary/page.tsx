import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import SalaryProfileEditor from '@/components/hr/SalaryProfileEditor';

export const instant = false;
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <div className="mx-auto max-w-4xl space-y-4"><Link href={`/hr/${id}`} className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline"><ArrowLeft size={14} />Hồ sơ nhân sự</Link><SalaryProfileEditor id={id} /></div>;
}
