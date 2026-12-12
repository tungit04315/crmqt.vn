'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { api } from '@/lib/api';
import { notify } from '@/components/ui/notify';
import { Alert, L, inp, newRequestId } from '@/components/ui/form';
import { formatDate, formatVnd } from '@/lib/opportunity-core';
import type { ProjectMeta } from '@/types/project';
import { TPL_LABEL } from '@/lib/project-core';
import ProjectForm, { type PFormValue } from './ProjectForm';
import { errMsg } from './ui';

/** Lập dự án từ một hợp đồng đã ký (chưa có dự án). Có thể mở sẵn bằng /projects/new?contractId=… */
export default function CreateProject() {
  const router = useRouter(), [meta, setMeta] = useState<ProjectMeta | null>(null), [err, setErr] = useState<string | null>(null), [requestId] = useState(newRequestId);
  const [contractId, setContractId] = useState(() => (typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('contractId') ?? ''));
  const [useTemplate, setUseTemplate] = useState(true);
  useEffect(() => { api<ProjectMeta>('/api/projects/meta').then(setMeta).catch(e => setErr(errMsg(e, 'Không tải được dữ liệu.'))); }, []);
  const ct = useMemo(() => meta?.contracts.find(c => c.id === contractId), [meta, contractId]);
  const initial: PFormValue = useMemo(() => ({ name: ct ? `Triển khai ${ct.title}` : '', description: '', managerUid: '', memberUids: [], startDate: ct?.signedDate ?? '', endDate: ct?.endDate ?? '' }), [ct]);
  return (<div className="mx-auto max-w-3xl space-y-4">
    <Link href="/projects" className="flex items-center gap-1 text-sm text-blue-600"><ArrowLeft size={14} />Danh sách dự án</Link>
    <h1 className="text-xl font-bold text-slate-900">Lập dự án triển khai</h1>
    {err && <Alert>{err}</Alert>}{!meta && !err && <p className="text-sm text-slate-500">Đang tải…</p>}
    {meta && !meta.can.create && <Alert>Chỉ Quản lý trở lên được lập dự án.</Alert>}
    {meta?.can.create && <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
      <L t="Hợp đồng đã ký *" hint="Mỗi hợp đồng có một dự án. Chỉ hiện hợp đồng đã ký và chưa có dự án."><select className={inp} value={contractId} onChange={e => setContractId(e.target.value)}>
        <option value="">— Chọn hợp đồng —</option>{meta.contracts.map(c => <option key={c.id} value={c.id}>{c.code} — {c.title} ({c.customerName})</option>)}</select></L>
      {meta.contracts.length === 0 && <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-700">Chưa có hợp đồng nào đủ điều kiện: hợp đồng cần được ký (đang hiệu lực) và chưa có dự án.</p>}
      {ct && <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs md:grid-cols-4"><div><div className="text-slate-500">Khách hàng</div><b>{ct.customerName}</b></div><div><div className="text-slate-500">Giá trị</div><b>{formatVnd(ct.value)}</b></div>
        <div><div className="text-slate-500">Ngày ký</div><b>{formatDate(ct.signedDate)}</b></div><div><div className="text-slate-500">Phụ trách hợp đồng</div><b>{ct.ownerName}</b></div></div>}
      {ct?.docKind && <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-blue-100 bg-blue-50/50 p-3 text-sm"><input type="checkbox" className="mt-0.5" checked={useTemplate} onChange={e => setUseTemplate(e.target.checked)} />
        <span><b>Tạo sẵn giai đoạn và công việc theo mẫu “{TPL_LABEL[ct.docKind]}”</b><span className="block text-xs text-slate-500">Hạn từng giai đoạn chia theo thời gian dự án (cần có ngày bắt đầu và kết thúc). Công việc giao cho người quản lý dự án, sửa hoặc xóa được sau.{meta.canTemplate && <> Chỉnh mẫu tại <Link href="/settings/project-templates" className="text-blue-600 underline">Cài đặt → Mẫu dự án</Link>.</>}</span></span></label>}
      {ct && <ProjectForm key={ct.id} initial={initial} staff={meta.staff} label="Lập dự án" onClose={() => router.push('/projects')}
        onSubmit={async v => { const r = await api<{ id: string; tasksCreated?: number; tasksFailed?: number }>('/api/projects', { method: 'POST', json: { requestId, contractId: ct.id, useTemplate: !!ct.docKind && useTemplate, ...v, startDate: v.startDate || null, endDate: v.endDate || null } }); notify.success(r.tasksCreated ? `Đã lập dự án và tạo ${r.tasksCreated} công việc mẫu.` : 'Đã lập dự án.'); if (r.tasksFailed) notify.error(`${r.tasksFailed} công việc mẫu chưa tạo được, bạn thêm lại trong dự án.`); router.push(`/projects/${r.id}`); }} />}
    </div>}
  </div>);
}
