'use client';
import { useEffect, useState } from 'react';
import { Header, Sidebar } from '@/components/dashboard/Shell';
import AuthGuard from '@/components/auth/AuthGuard';
import { useAuth } from '@/contexts/AuthContext';
import { normalizePrefs } from '@/lib/profile-core';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { profile } = useAuth(), [collapsed, setCollapsed] = useState(false);
  const pref = profile ? normalizePrefs(profile.preferences).sidebarCollapsed : false;
  useEffect(() => { const t = setTimeout(() => setCollapsed(pref), 0); return () => clearTimeout(t); }, [pref]); // Tùy chọn của tôi: thu gọn menu trái mặc định
  const [open, setOpen] = useState(false);
  return (
    <AuthGuard>
      <div className="min-h-screen bg-[#f1f5fb]">
        <Sidebar collapsed={collapsed} open={open} onClose={() => setOpen(false)} />
        <div className={`transition-all ${collapsed ? 'lg:pl-[72px]' : 'lg:pl-[216px]'}`}>
          <Header onToggle={() => (window.innerWidth < 1024 ? setOpen(o => !o) : setCollapsed(c => !c))} />
          <main className="p-4">{children}</main>
        </div>
      </div>
    </AuthGuard>
  );
}
