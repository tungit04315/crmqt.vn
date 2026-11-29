import AppShell from '@/components/layout/AppShell';

// Trang chỉ hiển thị sau khi xác thực phía trình duyệt nên tắt kiểm tra Instant (giống các module khác). AppShell mang lại thanh menu + header cho mọi trang con.
export const instant = false;
export default function Layout({ children }: { children: React.ReactNode }) { return <AppShell>{children}</AppShell>; }
