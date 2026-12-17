'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { getLead } from '@/lib/leads';
import LeadForm from '@/components/leads/LeadForm';
import FreshOnVisit from '@/components/ui/FreshOnVisit';
import { emptyLead, type Lead, type LeadInput } from '@/types/lead';

export default function EditLead() {
  const { id } = useParams<{ id: string }>(); const { profile } = useAuth();
  const [l, setL] = useState<Lead | null | undefined>(undefined);
  useEffect(() => { if (profile) getLead(id, profile.organizationId).then(setL).catch(() => setL(null)); }, [id, profile]);
  if (l === undefined || (l && l.id !== id)) return <p className="text-sm text-slate-500">Đang tải…</p>;
  if (!l) return <p className="text-sm text-slate-500">Không tìm thấy Lead hoặc bạn không có quyền xem.</p>;
  if (l.status === 'converted') return <p className="text-sm text-slate-500">Lead đã chuyển đổi, không thể sửa.</p>;
  const input = Object.fromEntries((Object.keys(emptyLead) as (keyof LeadInput)[]).map(k => [k, l[k] ?? ''])) as LeadInput;
  const updated = Math.floor(l.updatedAt?.toMillis() ?? 0); // SDK trình duyệt trả cả phần lẻ, máy chủ thì không
  return <div className="space-y-4"><h1 className="text-2xl font-bold text-slate-900">Chỉnh sửa {l.code}</h1><FreshOnVisit><LeadForm key={`${l.id}-${updated}`} id={id} initial={input} expectedUpdatedAt={updated} /></FreshOnVisit></div>;
}
