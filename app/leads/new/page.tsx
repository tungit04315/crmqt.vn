import LeadForm from '@/components/leads/LeadForm';
import FreshOnVisit from '@/components/ui/FreshOnVisit';
export default function NewLead() { return <div className="space-y-4"><h1 className="text-2xl font-bold text-slate-900">Tiếp nhận Lead</h1><FreshOnVisit><LeadForm /></FreshOnVisit></div>; }
