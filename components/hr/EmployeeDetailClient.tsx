'use client';
import { useAuth } from '@/contexts/AuthContext';
import EmployeeDetail from './EmployeeDetail';

export default function EmployeeDetailClient({ id }: { id: string }) { const { profile } = useAuth(); return <EmployeeDetail id={id} role={profile?.role ?? ''} uid={profile?.uid ?? ''} />; }
