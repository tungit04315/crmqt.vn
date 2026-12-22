import DocForm from '@/components/training/DocForm';
import FreshOnVisit from '@/components/ui/FreshOnVisit';
export const instant = false;
export default function Page() { return <FreshOnVisit><DocForm mode="create" /></FreshOnVisit>; }
