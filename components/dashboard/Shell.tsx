'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import * as Icons from 'lucide-react';
import { menu } from '@/lib/dashboard-data';
import { useAuth } from '@/contexts/AuthContext';
import { Modal } from '@/components/ui/Modal';
import { Alert, FormFooter } from '@/components/ui/form';
import type { Role } from '@/types/user';
import { CARE_ROLES } from '@/lib/care-core';
import { TASK_MANAGER_ROLES } from '@/lib/task-core';
import { WRITE_ROLES } from '@/lib/opportunity-core';
import { CONTRACT_VIEW_ROLES, CONTRACT_WRITE_ROLES } from '@/lib/contract-core';
import { REPORTS, reportsForRole } from '@/lib/reports/registry';
import { RECV_VIEW_ROLES } from '@/lib/receivable-core';

export const Ic = ({ n, ...p }: { n: string } & Icons.LucideProps) => {
  const C = (Icons as unknown as Record<string, Icons.LucideIcon>)[n]; return <C {...p} />;
};

type Item = { label: string; icon: string; href: string; children?: { label: string; href: string }[] };
// Menu phân cấp: thêm `children` cho mục nào cần mở rộng
const tree: Item[] = menu.map(([label, icon, href]) => label === 'Khách hàng'
  ? { label, icon, href, children: [
      { label: 'Tất cả khách hàng', href: '/customers' },
      { label: 'Nhóm khách hàng', href: '/customers/groups' },
      { label: 'Khách hàng tiềm năng', href: '/leads' },
      { label: 'Lịch sử tương tác', href: '/customers/activities' }] }
  : label === 'Cơ hội bán hàng'
  ? { label, icon, href, children: [
      { label: 'Tất cả cơ hội', href: '/opportunities' },
      { label: 'Pipeline', href: '/opportunities/pipeline' },
      { label: 'Cơ hội của tôi', href: '/opportunities/mine' },
      { label: 'Cơ hội thành công', href: '/opportunities/won' },
      { label: 'Cơ hội thất bại', href: '/opportunities/lost' },
      { label: 'Dự báo & phân tích', href: '/opportunities/forecast' },
      { label: 'Cấu hình giai đoạn', href: '/opportunities/stages' }] }
  : label === 'Chăm sóc khách hàng'
  ? { label, icon, href, children: [
      { label: 'Tất cả yêu cầu', href: '/care/tickets' },
      { label: 'Yêu cầu mới', href: '/care/tickets/status/new' },
      { label: 'Yêu cầu đang xử lý', href: '/care/tickets/status/in-progress' },
      { label: 'Yêu cầu chờ phản hồi', href: '/care/tickets/status/waiting' },
      { label: 'Yêu cầu đã giải quyết', href: '/care/tickets/status/resolved' }] }
  : label === 'Công việc'
  ? { label, icon, href, children: [
      { label: 'Tất cả công việc', href: '/tasks' },
      { label: 'Công việc của tôi', href: '/tasks/mine' },
      { label: 'Công việc được giao', href: '/tasks/assigned' },
      { label: 'Tạo công việc', href: '/tasks/create' },
      { label: 'Công việc quá hạn', href: '/tasks/overdue' },
      { label: 'Công việc hoàn thành', href: '/tasks/done' },
      { label: 'Công việc đã xóa', href: '/tasks/trash' },
      { label: 'Cấu hình công việc', href: '/tasks/settings' }] }
  : label === 'Sản phẩm & Dịch vụ'
  ? { label, icon, href, children: [
      { label: 'Tất cả sản phẩm & dịch vụ', href: '/products' },
      { label: 'Bảng giá', href: '/products/price-lists' },
      { label: 'Giá theo nhóm KH', href: '/products/group-prices' },
      { label: 'Ưu tiên nhóm KH', href: '/products/group-priorities' },
      { label: 'Chính sách chiết khấu', href: '/products/discounts' },
      { label: 'Tính thử giá', href: '/products/price-check' },
      { label: 'Lịch sử thay đổi giá', href: '/products/price-history' },
      { label: 'Nhóm sản phẩm', href: '/products/product-groups' },
      { label: 'Nhóm dịch vụ', href: '/products/service-groups' },
      { label: 'Đơn vị tính', href: '/products/units' },
      { label: 'Thuế suất', href: '/products/tax-rates' },
      { label: 'Yêu cầu đổi giá', href: '/products/price-requests' }] }
  : label === 'Báo giá & Đơn hàng'
  ? { label, icon, href, children: [
      { label: 'Danh sách báo giá', href: '/quotations' },
      { label: 'Tạo báo giá', href: '/quotations/new' }] }
  : label === 'Hợp đồng'
  ? { label, icon, href, children: [
      { label: 'Tất cả hợp đồng', href: '/contracts' },
      { label: 'Tạo hợp đồng', href: '/contracts/new' },
      { label: 'Hợp đồng dự thảo', href: '/contracts/view/draft' },
      { label: 'Hợp đồng chờ duyệt', href: '/contracts/view/pending_approval' },
      { label: 'Hợp đồng chờ ký', href: '/contracts/view/pending_signature' },
      { label: 'Hợp đồng đang hiệu lực', href: '/contracts/view/active' },
      { label: 'Hợp đồng sắp hết hạn', href: '/contracts/view/expiring' },
      { label: 'Hợp đồng đã kết thúc', href: '/contracts/view/ended' },
      { label: 'Phiên bản hợp đồng', href: '/contracts/versions' },
      { label: 'Phụ lục hợp đồng', href: '/contracts/appendices' },
      { label: 'Biên bản nghiệm thu', href: '/contracts/acceptances' },
      { label: 'Hồ sơ bàn giao', href: '/contracts/handovers' },
      { label: 'Yêu cầu gia hạn', href: '/contracts/renewals' },
      { label: 'Yêu cầu điều chỉnh', href: '/contracts/adjustments' },
      { label: 'Quản lý thanh lý', href: '/contracts/liquidations' },
      { label: 'Lịch sử gia hạn', href: '/contracts/renewal-history' }] }
  : label === 'Báo cáo & Phân tích'
  ? { label, icon, href, children: [{ label: 'Trung tâm báo cáo', href: '/reports' }, ...REPORTS.map(r => ({ label: r.title, href: `/reports/${r.key}` }))] }
  : label === 'Cài đặt & Phân quyền'
  ? { label, icon, href, children: [{ label: 'Thông tin doanh nghiệp', href: '/settings/company' }, { label: 'Tài khoản & Phân quyền', href: '/settings/users' }, { label: 'Phòng ban', href: '/settings/departments' }] }
  : { label, icon, href });

// Khớp theo đường dẫn; mục con có đường dẫn dài hơn sẽ được ưu tiên
const hit = (path: string, href: string, all: string[] = []) =>
  (path === href || path.startsWith(href + '/')) && !all.some(o => o.length > href.length && (path === o || path.startsWith(o + '/')));

export function Sidebar({ collapsed, open, onClose }: { collapsed: boolean; open: boolean; onClose: () => void }) {
  const path = usePathname();
  const { profile } = useAuth();
  const [expanded, setExpanded] = useState<string[]>([]);
  // Mục "Chăm sóc khách hàng" chỉ hiện với vai có quyền (máy chủ vẫn kiểm tra lại ở mọi API)
  const salesRole = !!profile && WRITE_ROLES.includes(profile.role);
  const items = tree.filter(i => i.label !== 'Chăm sóc khách hàng' || (!!profile && CARE_ROLES.includes(profile.role)))
    // Báo giá & thông tin doanh nghiệp: chỉ vai có phạm vi bán hàng (khớp máy chủ: super_admin, director, manager, sales)
    .filter(i => i.label !== 'Báo giá & Đơn hàng' || salesRole)
    // Hợp đồng: kế toán/vận hành chỉ xem; "Tạo hợp đồng" chỉ hiện với vai được tạo (máy chủ vẫn kiểm tra lại ở mọi API)
    .filter(i => i.label !== 'Hợp đồng' || (!!profile && CONTRACT_VIEW_ROLES.includes(profile.role)))
    .map(i => (i.label === 'Hợp đồng' ? { ...i, children: i.children?.filter(c => c.href !== '/contracts/new' || (!!profile && CONTRACT_WRITE_ROLES.includes(profile.role))) } : i))
    // Thu chi & Công nợ: chỉ vai có quyền xem công nợ (khớp máy chủ)
    .filter(i => i.label !== 'Thu chi & Công nợ' || (!!profile && RECV_VIEW_ROLES.includes(profile.role)))
    // Báo cáo: chỉ liệt kê báo cáo mà vai trò được xem (máy chủ vẫn kiểm tra lại ở mọi API)
    .map(i => (i.label === 'Báo cáo & Phân tích' ? { ...i, children: i.children?.filter(c => c.href === '/reports' || (!!profile && reportsForRole(profile.role).some(r => c.href === `/reports/${r.key}`))) } : i))
    .map(i => (i.label === 'Cài đặt & Phân quyền' && !salesRole ? { ...i, children: undefined } : i))
    // Công việc: "đã xóa" dành cho quản lý trở lên, "cấu hình" chỉ Super Admin (máy chủ vẫn kiểm tra lại ở mọi API)
    .map(i => (i.label === 'Công việc' ? { ...i, children: i.children?.filter(c => (c.href !== '/tasks/trash' || (!!profile && TASK_MANAGER_ROLES.includes(profile.role))) && (c.href !== '/tasks/settings' || profile?.role === 'super_admin')) } : i));
  const kids = (i: Item) => i.children?.map(c => c.href) ?? [];
  const childActive = (i: Item) => !!i.children?.some(c => hit(path, c.href, kids(i)));

  useEffect(() => {
    items.forEach(i => { if (childActive(i)) setExpanded(e => e.includes(i.label) ? e : [...e, i.label]); });
  }, [path, profile]); // eslint-disable-line react-hooks/exhaustive-deps

  const base = 'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-[13px] transition-colors';
  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={onClose} />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex flex-col bg-[#0b1f4d] text-white transition-all
        ${open ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0 ${collapsed ? 'w-[72px]' : 'w-[216px]'}`}>
        <div className="flex h-14 items-center gap-2 border-b border-white/10 px-4 text-xl font-bold">
          <Icons.Hexagon className="fill-sky-500 text-sky-400" size={28} />{!collapsed && 'CRM'}
        </div>
        <nav className="sidebar-scroll flex-1 space-y-0.5 overflow-y-auto p-2">
          {items.map(item => {
            if (!item.children || collapsed) {
              const active = item.children ? childActive(item) : hit(path, item.href);
              return (<Link key={item.href} href={item.href} title={item.label} onClick={onClose}
                className={`${base} ${active ? 'bg-blue-600 font-semibold' : 'text-slate-200 hover:bg-white/10'}`}>
                <Ic n={item.icon} size={18} className="shrink-0" />{!collapsed && <span className="truncate">{item.label}</span>}</Link>);
            }
            const isOpen = expanded.includes(item.label), active = childActive(item);
            return (<div key={item.label}>
              <button onClick={() => setExpanded(e => isOpen ? e.filter(x => x !== item.label) : [...e, item.label])} aria-expanded={isOpen}
                className={`${base} ${active ? 'bg-white/10 font-semibold' : 'text-slate-200 hover:bg-white/10'}`}>
                <Ic n={item.icon} size={18} className="shrink-0" /><span className="flex-1 truncate text-left">{item.label}</span>
                <Icons.ChevronDown size={14} className={`shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} /></button>
              {isOpen && <div className="ml-5 mt-0.5 space-y-0.5 border-l border-white/15 pl-2">{item.children.map(c => (
                <Link key={c.href} href={c.href} onClick={onClose}
                  className={`block truncate rounded-md px-3 py-1.5 text-[12.5px] transition-colors ${hit(path, c.href, kids(item)) ? 'bg-blue-600 font-semibold' : 'text-slate-300 hover:bg-white/10'}`}>{c.label}</Link>))}</div>}
            </div>);
          })}
        </nav>
        {!collapsed && (
          <div className="m-3 rounded-xl bg-gradient-to-br from-blue-900 to-blue-700 p-4 text-xs">
            <div className="text-sm font-semibold">Enterprise CRM</div>
            <div className="mt-1 text-slate-300">Kết nối dữ liệu - Tối ưu vận hành<br />Tăng trưởng bền vững</div>
          </div>)}
      </aside>
    </>);
}

const ROLE_LABEL: Record<Role, string> = { super_admin: 'Quản trị viên', director: 'Giám đốc', manager: 'Quản lý', sales: 'Kinh doanh', operations: 'Vận hành', accountant: 'Kế toán', customer_service: 'Chăm sóc khách hàng' };

export function Header({ onToggle }: { onToggle: () => void }) {
  const { profile, logout } = useAuth(), router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [noti, setNoti] = useState(false);
  const [askLogout, setAskLogout] = useState(false), [loggingOut, setLoggingOut] = useState(false), [logoutErr, setLogoutErr] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const name = profile?.displayName || profile?.email || 'Tài khoản';
  const parts = name.trim().split(/\s+/), initials = (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0].slice(0, 2)).toUpperCase();
  useEffect(() => { // menu người dùng: bấm ra ngoài hoặc nhấn Esc để đóng
    if (!menuOpen) return;
    const down = (e: MouseEvent) => { const box = menuRef.current; if (box && !box.contains(e.target as Node)) setMenuOpen(false); }; // chưa gắn ref thì không tự đóng menu
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('mousedown', down); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [menuOpen]);
  const closeLogout = () => { if (!loggingOut) setAskLogout(false); };
  async function doLogout(e: FormEvent) {
    e.preventDefault(); if (loggingOut) return;
    setLoggingOut(true); setLogoutErr(null);
    try { await logout(); router.replace('/login'); } // AuthGuard cũng tự chuyển về /login khi phiên kết thúc
    catch { setLogoutErr('Không đăng xuất được. Vui lòng kiểm tra kết nối và thử lại.'); setLoggingOut(false); }
  }
  return (<>
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-slate-200 bg-white px-4">
      <button onClick={onToggle} aria-label="Toggle sidebar"><Icons.Menu size={20} /></button>
      <div className="relative max-w-xl flex-1">
        <Icons.Search size={16} className="absolute left-3 top-2.5 text-slate-400" />
        <input placeholder="Tìm kiếm khách hàng, hợp đồng, công việc..."
          className="h-9 w-full rounded-lg bg-slate-100 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-blue-200" />
      </div>
      <div className="ml-auto flex items-center gap-4 text-slate-600">
        <div className="relative">
          <button onClick={() => setNoti(!noti)} className="relative"><Icons.Bell size={20} />
            <span className="absolute -right-1 -top-1 rounded-full bg-red-500 px-1 text-[10px] text-white">3</span></button>
          {noti && <div className="absolute right-0 top-8 w-64 rounded-lg border bg-white p-3 text-sm shadow-lg">
            <b>Thông báo</b><p className="mt-2 text-slate-500">Hợp đồng ABC sắp hết hạn (15/05)</p></div>}
        </div>
        <Icons.Calendar size={20} /><Icons.MessageSquare size={20} />
        <div className="relative" ref={menuRef}>
          <button onClick={() => setMenuOpen(!menuOpen)} aria-haspopup="menu" aria-expanded={menuOpen} className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-blue-100 text-sm font-semibold text-blue-700">{initials}</span>
            <span className="hidden text-left leading-tight md:block"><span className="block max-w-[180px] truncate text-[13px] font-semibold text-slate-900">{name}</span>
              <span className="text-[11px] text-slate-500">{profile ? ROLE_LABEL[profile.role] : ''}</span></span>
            <Icons.ChevronDown size={16} /></button>
          {menuOpen && <div role="menu" className="absolute right-0 top-11 w-56 rounded-lg border bg-white py-1 text-sm shadow-lg">
            <div className="border-b px-3 py-2"><div className="truncate text-xs font-medium text-slate-700">{name}</div>
              {profile?.email && <div className="truncate text-xs text-slate-500">{profile.email}</div>}
              {profile && <div className="truncate text-xs text-slate-500">{ROLE_LABEL[profile.role]}{profile.position ? ` · ${profile.position}` : ''}</div>}</div>
            {['Hồ sơ cá nhân', 'Cài đặt'].map(t => <div key={t} className="cursor-pointer px-3 py-2 hover:bg-slate-50">{t}</div>)}
            <button role="menuitem" onClick={() => { setMenuOpen(false); setLogoutErr(null); setAskLogout(true); }} className="flex w-full items-center gap-2 border-t px-3 py-2 text-left text-red-600 hover:bg-red-50"><Icons.LogOut size={15} />Đăng xuất</button></div>}
        </div>
      </div>
    </header>
    {askLogout && <Modal title="Đăng xuất" onClose={closeLogout}>
      <form onSubmit={doLogout} className="space-y-3">
        <p className="text-sm text-slate-600">Bạn sắp đăng xuất khỏi tài khoản <b>{name}</b>. Bạn sẽ cần đăng nhập lại để tiếp tục sử dụng hệ thống.</p>
        {logoutErr && <Alert>{logoutErr}</Alert>}
        <FormFooter busy={loggingOut} label="Đăng xuất" onClose={closeLogout} danger />
      </form></Modal>}
  </>);
}
