import AppShell from '@/components/layout/AppShell';

export const instant = false;
export default function Layout({ children }: { children: React.ReactNode }) { return <AppShell>{children}</AppShell>; }
