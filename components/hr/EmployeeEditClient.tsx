'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { EmployeeDto } from '@/lib/server/hr';
import { errMsg } from '@/components/catalog/shared';
import { ErrorBanner } from '@/components/ui/kit';
import EmployeeForm from './EmployeeForm';

export default function EmployeeEditClient({ id }: { id: string }) {
  const [e, setE] = useState<EmployeeDto | null>(null), [err, setErr] = useState<string | null>(null);
  useEffect(() => { api<EmployeeDto>(`/api/hr/employees/${id}`).then(setE).catch(x => setErr(errMsg(x, 'Không tải được hồ sơ.'))); }, [id]);
  if (err) return <ErrorBanner>{err}</ErrorBanner>;
  return e ? <EmployeeForm key={e.id} initial={e} /> : <p className="p-6 text-sm text-slate-400">Đang tải…</p>;
}
