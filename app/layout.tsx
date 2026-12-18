import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '@/contexts/AuthContext';
import { NotifyHost } from '@/components/ui/notify';
import ComingSoonGuard from '@/components/ui/ComingSoonGuard';
import IdleGuard from '@/components/auth/IdleGuard';

export const metadata: Metadata = {
  title: 'CRM Enterprise Solutions',
  description: 'Hệ thống quản trị doanh nghiệp',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>
        <AuthProvider>{children}<IdleGuard /></AuthProvider>
        <NotifyHost />
        <ComingSoonGuard />
      </body>
    </html>
  );
}
