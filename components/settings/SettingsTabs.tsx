'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Building2, Filter, FolderKanban, ListChecks, Network, Users, Wallet, FileText } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { focusRing } from '@/components/ui/kit';

const TABS = [{ href: '/settings/company', label: 'Doanh nghiệp', icon: Building2 }, { href: '/settings/users', label: 'Tài khoản & Phân quyền', icon: Users }, { href: '/settings/departments', label: 'Phòng ban', icon: Network }, { href: '/settings/tasks', label: 'Cấu hình công việc', icon: ListChecks, admin: true }, { href: '/settings/sales-stages', label: 'Giai đoạn bán hàng', icon: Filter, manager: true }, { href: '/settings/project-templates', label: 'Mẫu dự án', icon: FolderKanban, director: true }, { href: '/settings/payroll', label: 'Lương & hoa hồng', icon: Wallet, director: true }, { href: '/settings/contract-templates', label: 'Mẫu hợp đồng', icon: FileText, director: true }];
export default function SettingsTabs() {
  const path = usePathname(), { profile } = useAuth();
  return (<nav aria-label="Cài đặt" className="mb-5 flex gap-1 overflow-x-auto shadow-[inset_0_-1px_0_#e2e8f0] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">{TABS.filter(t => (!('manager' in t) || ['super_admin', 'director', 'manager'].includes(profile?.role ?? '')) && (!('admin' in t) || profile?.role === 'super_admin') && (!('director' in t) || profile?.role === 'super_admin' || profile?.role === 'director')).map(t => { const on = path.startsWith(t.href), I = t.icon; return (
    <Link key={t.href} href={t.href} aria-current={on ? 'page' : undefined} className={`inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium ${focusRing} ${on ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}><I size={16} />{t.label}</Link>); })}</nav>);
}
