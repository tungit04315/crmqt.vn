import PayrollPeriodView from '@/components/hr/PayrollPeriodView';
export const instant = false;
export default async function Page({ params }: { params: Promise<{ month: string }> }) { return <PayrollPeriodView month={(await params).month} />; }
