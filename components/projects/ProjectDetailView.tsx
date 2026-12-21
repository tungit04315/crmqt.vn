'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { notify, confirmDelete } from '@/components/ui/notify';
import { Modal } from '@/components/ui/Modal';
import { Alert, FormFooter, L, area } from '@/components/ui/form';
import Timeline from '@/components/ui/HistoryTimeline';
import { formatDate, formatVnd } from '@/lib/opportunity-core';
import { MAX_PHASES, NOTE_REQUIRED, P_STATUS_LABEL, PHASE_LABEL, PHASE_STATUSES, phaseOverdue, phaseSummary, type Phase, type PhaseStatus, type PStatus } from '@/lib/project-core';
import { todayVN } from '@/lib/quotation-core';
import type { ProjectDetail, ProjectMeta } from '@/types/project';
import type { TaskDto } from '@/types/task';
import ProjectForm from './ProjectForm';
import TaskDrawer from './TaskDrawer';
import { StatusBadge, useTaskMeta } from '@/components/tasks/ui';
import { btn, Empty, errMsg, HIST_META, ProgressBar, PStatusBadge } from './ui';

type Tab = 'overview' | 'phases' | 'tasks' | 'history';
const STATUS_BTN: Record<PStatus, string> = { not_started: '', in_progress: 'bg-blue-600 text-white', on_hold: 'border border-amber-200 text-amber-700 hover:bg-amber-50', pending_acceptance: 'bg-violet-600 text-white', completed: 'bg-emerald-600 text-white', cancelled: 'border border-red-200 text-red-600 hover:bg-red-50' };
const STATUS_ACT: Record<PStatus, string> = { not_started: '', in_progress: 'Bắt đầu / mở lại', on_hold: 'Tạm dừng', pending_acceptance: 'Chuyển chờ nghiệm thu', completed: 'Xác nhận hoàn thành', cancelled: 'Hủy dự án' };

export default function ProjectDetailView() {
  const { id } = useParams<{ id: string }>(), router = useRouter();
  const [d, setD] = useState<ProjectDetail | null>(null), [err, setErr] = useState<string | null>(null), [tab, setTab] = useState<Tab>('overview'), [tasks, setTasks] = useState<TaskDto[] | null>(null);
  const [edit, setEdit] = useState<ProjectMeta | null>(null), [toStatus, setToStatus] = useState<PStatus | null>(null), [busy, setBusy] = useState(false);
  const load = useCallback(() => api<ProjectDetail>(`/api/projects/${id}`).then(setD).catch(e => setErr(errMsg(e, 'Không tải được dự án.'))), [id]);
  useEffect(() => { load(); }, [load]);
  const loadTasks = useCallback(() => api<{ items: TaskDto[] }>(`/api/tasks?projectId=${id}&limit=50`).then(r => setTasks(r.items)).catch(() => setTasks(t => t ?? [])), [id]);
  useEffect(() => { if (tab === 'tasks') loadTasks(); }, [tab, loadTasks]);
  // Công việc đang mở trong khung trượt nằm trên địa chỉ (?task=<id>): nút Back chỉ đóng khung, gửi đường dẫn được cho người khác
  const { meta: taskMeta } = useTaskMeta(), [openId, setOpenId] = useState<string | null>(null), pushed = useRef(false);
  useEffect(() => {
    const sync = () => { const q = new URLSearchParams(window.location.search), t = q.get('task'); setOpenId(t); if (t || q.get('tab') === 'tasks') setTab('tasks'); };
    sync(); window.addEventListener('popstate', sync); return () => window.removeEventListener('popstate', sync);
  }, []);
  const urlWith = (t: string | null) => { const q = new URLSearchParams(window.location.search); q.delete('tab'); if (t) q.set('task', t); else q.delete('task'); const s = q.toString(); return `${window.location.pathname}${s ? `?${s}` : ''}`; };
  const openTask = (t: string) => { if (openId) window.history.replaceState(null, '', urlWith(t)); else { window.history.pushState(null, '', urlWith(t)); pushed.current = true; } setOpenId(t); };
  const closeTask = () => { if (pushed.current) { pushed.current = false; window.history.back(); } else { window.history.replaceState(null, '', urlWith(null)); } setOpenId(null); };
  const afterTaskChange = () => { loadTasks(); load(); };
  if (err && !d) return <div className="space-y-2"><p className="text-sm text-red-500">{err}</p><Link href="/projects" className="text-sm text-blue-600 underline">Về danh sách dự án</Link></div>;
  if (!d) return <p className="text-sm text-slate-500">Đang tải…</p>;
  const p = d.project, can = d.can, ST = p.stats;
  const openEdit = async () => { try { setEdit(await api<ProjectMeta>('/api/projects/meta')); } catch (e) { notify.error(errMsg(e)); } };
  const del = async () => { if (!(await confirmDelete(`dự án ${p.code}`))) return; setBusy(true); try { await api(`/api/projects/${id}`, { method: 'DELETE' }); notify.success(`Đã xóa dự án ${p.code}.`); router.push('/projects'); } catch (e) { notify.error(errMsg(e), 'Xóa thất bại'); setBusy(false); } };
  const taskLink = `/tasks/create?projectId=${id}&customerId=${p.customerId}&contractId=${p.contractId}`;
  const info: [string, React.ReactNode][] = [['Khách hàng', <Link key="c" href={`/customers/${p.customerId}`} className="text-blue-700 hover:underline">{p.customerCode} – {p.customerName}</Link>],
    ['Hợp đồng', <Link key="h" href={`/contracts/${p.contractId}`} className="text-blue-700 hover:underline">{p.contractCode} · {formatVnd(p.contractValue)}</Link>], ['Người quản lý dự án', p.managerName], ['Phụ trách hợp đồng', p.ownerName],
    ['Bắt đầu / kết thúc dự kiến', `${formatDate(p.startDate)} – ${formatDate(p.endDate)}`], ['Thực tế', `${formatDate(p.actualStartDate)} – ${formatDate(p.actualEndDate)}`]];
  const ps = phaseSummary(p.phases), tabs: [Tab, string][] = [['overview', 'Tổng quan'], ['phases', `Giai đoạn (${ps.done}/${ps.total})`], ['tasks', `Công việc (${ST.total})`], ['history', 'Lịch sử']];
  return (<div className="space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><Link href="/projects" className="text-xs text-slate-500 hover:underline">← Dự án triển khai</Link>
      <h1 className="text-2xl font-bold text-slate-900">{p.code} · {p.name}</h1><div className="mt-1 flex items-center gap-2"><PStatusBadge s={p.status} />{p.overdue && <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-600">Trễ {p.overdueDays} ngày</span>}</div></div>
      <div className="flex flex-wrap gap-2">
        {can.addTask && <Link href={taskLink} className={`${btn} border border-blue-200 text-blue-700 hover:bg-blue-50`}>+ Thêm công việc</Link>}
        {can.edit && <button disabled={busy} onClick={openEdit} className={`${btn} border border-slate-200 text-slate-700 hover:bg-slate-50`}>Chỉnh sửa</button>}
        {can.status.map(s => <button key={s} disabled={busy} onClick={() => setToStatus(s)} className={`${btn} ${STATUS_BTN[s]}`}>{STATUS_ACT[s]}</button>)}
        {can.remove && <button disabled={busy} onClick={del} className={`${btn} border border-red-200 text-red-600 hover:bg-red-50`}>Xóa</button>}</div></div>
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:col-span-1"><div className="mb-2 text-xs text-slate-500">Tiến độ dự án</div><ProgressBar pct={ST.progress} /></div>
      {([['Công việc hoàn thành', `${ST.done}/${ST.total}`, 'text-slate-900'], ['Công việc trễ hạn', String(ST.overdue), ST.overdue ? 'text-red-600' : 'text-slate-900'], ['Thành viên', String(p.members.length + 1), 'text-slate-900']] as const).map(([l, v, c]) => <div key={l} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="text-xs text-slate-500">{l}</div><b className={`text-2xl ${c}`}>{v}</b></div>)}</div>
    <div className="flex gap-1 overflow-x-auto border-b border-slate-200">{tabs.map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`whitespace-nowrap px-4 py-2 text-sm ${tab === k ? 'border-b-2 border-blue-600 font-semibold text-blue-700' : 'text-slate-500 hover:text-slate-800'}`}>{l}</button>)}</div>
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      {tab === 'overview' && <div className="space-y-4"><dl className="grid gap-3 text-sm md:grid-cols-2">{info.map(([k, v]) => <div key={k}><dt className="text-xs text-slate-500">{k}</dt><dd className="font-medium text-slate-900">{v}</dd></div>)}</dl>
        <div><h3 className="mb-1 text-xs font-semibold uppercase text-slate-500">Thành viên</h3><div className="flex flex-wrap gap-1.5"><span className="rounded-full bg-blue-600 px-2.5 py-0.5 text-xs text-white">{p.managerName} · quản lý</span>{p.members.map(m => <span key={m.uid} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-700">{m.name}</span>)}</div></div>
        <div><h3 className="mb-1 text-xs font-semibold uppercase text-slate-500">Mô tả</h3>{p.description ? <p className="whitespace-pre-wrap text-sm text-slate-700">{p.description}</p> : <p className="text-sm text-slate-400">Chưa có mô tả.</p>}</div></div>}
      {tab === 'phases' && <PhasesTab key={p.version} phases={p.phases} canEdit={can.edit} onSave={async ph => { await api(`/api/projects/${id}/phases`, { method: 'PUT', json: { version: p.version, phases: ph } }); notify.success('Đã lưu giai đoạn.'); await load(); }} />}
      {tab === 'tasks' && (tasks === null ? <Empty>Đang tải…</Empty> : tasks.length === 0 ? <Empty>Chưa có công việc nào.{can.addTask && <> <Link href={taskLink} className="text-blue-600 underline">Thêm công việc</Link></>}</Empty> :
        <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-xs"><thead className="bg-slate-50 text-left text-slate-500"><tr>{['Mã', 'Công việc', 'Người thực hiện', 'Deadline', 'Tiến độ', 'Trạng thái'].map(h => <th key={h} className="p-2 font-medium">{h}</th>)}</tr></thead>
          <tbody>{tasks.map(t => <tr key={t.id} onClick={e => { if (!(e.target as HTMLElement).closest('a')) openTask(t.id); }} className={`cursor-pointer border-b last:border-0 hover:bg-slate-50 ${openId === t.id ? 'bg-blue-50/70' : ''}`}><td className="p-2 font-medium">{t.code}</td><td className="max-w-[260px] p-2"><Link href={`/tasks/${t.id}`} onClick={e => { if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); openTask(t.id); }} className="block truncate font-semibold text-blue-700 hover:underline">{t.title}</Link></td>
            <td className="p-2">{t.ownerName}</td><td className={`whitespace-nowrap p-2 ${t.overdue ? 'text-red-600' : ''}`}>{t.deadlineAt ? new Date(t.deadlineAt).toLocaleDateString('vi-VN') : '—'}</td><td className="w-36 p-2"><ProgressBar pct={t.statusGroup === 'done' ? 100 : t.progress} slim /></td><td className="p-2"><StatusBadge cfg={taskMeta?.config} s={t.status} /></td></tr>)}</tbody></table>
          {tasks.length >= 50 && <p className="p-2 text-xs text-slate-400">Hiển thị 50 công việc đầu tiên. Xem đầy đủ ở mục Công việc.</p>}</div>)}
      {tab === 'history' && <Timeline items={d.history} meta={HIST_META} />}</div>
    {openId && <TaskDrawer id={openId} ids={(tasks ?? []).map(t => t.id)} onSelect={openTask} onClose={closeTask} onChanged={afterTaskChange} backLabel={`Dự án ${p.code}`} />}
    {edit && <Modal title="Chỉnh sửa dự án" onClose={() => setEdit(null)} wide><ProjectForm label="Lưu thay đổi" staff={edit.staff} lockManager={!can.manage} onClose={() => setEdit(null)}
      initial={{ name: p.name, description: p.description, managerUid: p.managerUid, memberUids: p.members.map(m => m.uid), startDate: p.startDate ?? '', endDate: p.endDate ?? '' }}
      onSubmit={async v => { await api(`/api/projects/${id}`, { method: 'PATCH', json: { ...v, version: p.version, startDate: v.startDate || null, endDate: v.endDate || null } }); notify.success('Đã lưu dự án.'); setEdit(null); await load(); }} /></Modal>}
    {toStatus && <StatusModal to={toStatus} onClose={() => setToStatus(null)} onSubmit={async note => { await api(`/api/projects/${id}/status`, { method: 'POST', json: { status: toStatus, note, version: p.version } }); notify.success(`Đã chuyển sang “${P_STATUS_LABEL[toStatus]}”.`); setToStatus(null); await load(); }} />}
  </div>);
}

function StatusModal({ to, onClose, onSubmit }: { to: PStatus; onClose: () => void; onSubmit: (note: string) => Promise<void> }) {
  const [note, setNote] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null), need = NOTE_REQUIRED.includes(to);
  return (<Modal title={`Chuyển sang “${P_STATUS_LABEL[to]}”`} onClose={onClose}><form onSubmit={async e => { e.preventDefault(); setBusy(true); setErr(null); try { await onSubmit(note.trim()); } catch (x) { setErr(errMsg(x)); setBusy(false); } }} className="space-y-3">
    {to === 'cancelled' && <p className="rounded-lg bg-red-50 p-3 text-xs text-red-600">Hủy dự án sẽ nhả hợp đồng để có thể lập dự án khác. Công việc đã tạo vẫn được giữ.</p>}
    <L t={need ? 'Lý do *' : 'Ghi chú'}><textarea className={area} required={need} maxLength={1000} value={note} onChange={e => setNote(e.target.value)} /></L>
    {err && <Alert>{err}</Alert>}<FormFooter busy={busy} label="Xác nhận" onClose={onClose} /></form></Modal>);
}

const PH_COLOR: Record<PhaseStatus, string> = { todo: 'bg-slate-100 text-slate-600', doing: 'bg-blue-50 text-blue-700', done: 'bg-emerald-50 text-emerald-700' };
/** Danh sách giai đoạn: đổi trạng thái, đổi tên / hạn, thêm / xóa / sắp xếp; bấm Lưu để ghi cả danh sách một lần. */
function PhasesTab({ phases, canEdit, onSave }: { phases: Phase[]; canEdit: boolean; onSave: (p: Phase[]) => Promise<void> }) {
  const [rows, setRows] = useState(phases), [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null), today = todayVN(), dirty = JSON.stringify(rows) !== JSON.stringify(phases);
  const set = (i: number, patch: Partial<Phase>) => setRows(r => r.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: -1 | 1) => setRows(r => { const j = i + d; if (j < 0 || j >= r.length) return r; const c = [...r]; [c[i], c[j]] = [c[j], c[i]]; return c; });
  const done = rows.filter(r => r.status === 'done').length, pct = rows.length ? Math.round((done / rows.length) * 100) : 0;
  async function save() { setBusy(true); setErr(null); try { await onSave(rows); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); } }
  return (<div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-slate-500">Giai đoạn là các cột mốc lớn của dự án ({done}/{rows.length} đã xong).</p>
      {canEdit && <div className="flex gap-2">{rows.length < MAX_PHASES && <button onClick={() => setRows(r => [...r, { id: `new${r.length}${Date.now().toString(36)}`.slice(0, 12), name: '', dueDate: null, status: 'todo' }])} className={`${btn} border border-slate-200 text-slate-700 hover:bg-slate-50`}>+ Thêm giai đoạn</button>}
        <button disabled={!dirty || busy} onClick={save} className={`${btn} bg-blue-600 text-white`}>{busy ? 'Đang lưu…' : 'Lưu giai đoạn'}</button></div>}</div>
    {rows.length > 0 && <ProgressBar pct={pct} slim />}
    {err && <Alert>{err}</Alert>}
    {rows.length === 0 ? <Empty>Chưa có giai đoạn nào.{canEdit && ' Bấm “Thêm giai đoạn”, hoặc lập dự án theo mẫu ở lần sau.'}</Empty> :
      <ol className="space-y-2">{rows.map((r, i) => { const late = phaseOverdue(r, today); return (<li key={r.id} className={`flex flex-wrap items-center gap-2 rounded-xl border p-3 ${late ? 'border-red-200 bg-red-50/40' : 'border-slate-100 bg-slate-50/60'}`}>
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white text-xs font-bold text-slate-500 ring-1 ring-slate-200">{i + 1}</span>
        {canEdit ? <input value={r.name} onChange={e => set(i, { name: e.target.value })} maxLength={100} placeholder="Tên giai đoạn" className="h-9 min-w-[180px] flex-1 rounded-md border border-slate-200 bg-white px-2 text-sm outline-none focus:border-blue-500" /> : <span className="min-w-[180px] flex-1 text-sm font-medium">{r.name}</span>}
        {canEdit ? <input type="date" value={r.dueDate ?? ''} onChange={e => set(i, { dueDate: e.target.value || null })} className="h-9 rounded-md border border-slate-200 bg-white px-2 text-xs" /> : <span className="text-xs text-slate-500">{r.dueDate ? formatDate(r.dueDate) : 'Chưa đặt hạn'}</span>}
        {late && <span className="text-xs font-medium text-red-600">Trễ hạn</span>}
        {canEdit ? <select value={r.status} onChange={e => set(i, { status: e.target.value as PhaseStatus })} className={`h-9 rounded-md border border-slate-200 px-2 text-xs font-medium ${PH_COLOR[r.status]}`}>{PHASE_STATUSES.map(s => <option key={s} value={s}>{PHASE_LABEL[s]}</option>)}</select> : <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${PH_COLOR[r.status]}`}>{PHASE_LABEL[r.status]}</span>}
        {canEdit && <span className="flex gap-1 text-slate-400"><button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Lên" className="rounded px-1.5 hover:bg-white disabled:opacity-30">↑</button><button type="button" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label="Xuống" className="rounded px-1.5 hover:bg-white disabled:opacity-30">↓</button>
          <button type="button" onClick={() => setRows(x => x.filter((_, k) => k !== i))} aria-label="Xóa giai đoạn" className="rounded px-1.5 text-red-500 hover:bg-white">✕</button></span>}</li>); })}</ol>}</div>);
}
