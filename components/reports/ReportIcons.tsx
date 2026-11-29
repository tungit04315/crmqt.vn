import { BarChart3, FileSignature, FileText, Headphones, ListChecks, Target, TrendingUp, UserPlus, Users, Wallet, type LucideIcon } from 'lucide-react';
import type { Tone } from '@/components/ui/kit';

export const REPORT_ICON: Record<string, LucideIcon> = { customers: Users, leads: UserPlus, opportunities: Target, quotations: FileText, sales: TrendingUp, receivables: Wallet, contracts: FileSignature, tasks: ListChecks, care: Headphones };
export const REPORT_TONE: Record<string, Tone> = { customers: 'blue', leads: 'violet', opportunities: 'amber', quotations: 'slate', sales: 'green', receivables: 'red', contracts: 'blue', tasks: 'violet', care: 'amber' };
export const iconOf = (k: string): LucideIcon => REPORT_ICON[k] ?? BarChart3;
