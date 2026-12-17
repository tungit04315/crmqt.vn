'use client';
import { useEffect, useState } from 'react';
import { assignLead, listAssignees } from '@/lib/leads';
import { ApiError } from '@/lib/api';
import { Modal } from '@/components/ui/Modal';
import { Alert, FormFooter, L, area, inp } from '@/components/ui/form';
import { notify } from '@/components/ui/notify';

export default function LeadAssign({ leadId, ownerUid, onClose, onDone }: { leadId: string; ownerUid: string; onClose: () => void; onDone: () => void }) {
  const [users, setUsers] = useState<{ uid: string; name: string }[]>([]), [uid, setUid] = useState(''), [note, setNote] = useState('');
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  useEffect(() => { listAssignees().then(setUsers).catch((e: unknown) => setErr(e instanceof ApiError ? e.message : 'Không tải được danh sách.')); }, []);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (busy) return; if (!uid) return setErr('Vui lòng chọn người nhận.'); setBusy(true); setErr(null);
    try { await assignLead(leadId, uid, note.trim()); notify.success('Đã giao lại Lead.'); onDone(); }
    catch (x) { setErr(x instanceof ApiError ? x.message : 'Không giao được Lead.'); setBusy(false); }
  }
  return (<Modal title="Giao lại Lead" onClose={onClose}><form onSubmit={submit} className="space-y-3">
    {err && <Alert>{err}</Alert>}
    <L t="Người nhận"><select className={inp} value={uid} onChange={e => setUid(e.target.value)}><option value="">— Chọn —</option>{users.filter(u => u.uid !== ownerUid).map(u => <option key={u.uid} value={u.uid}>{u.name}</option>)}</select></L>
    <L t="Lý do (không bắt buộc)"><textarea className={area} maxLength={500} value={note} onChange={e => setNote(e.target.value)} /></L>
    <FormFooter busy={busy} label="Giao lại" onClose={onClose} /></form></Modal>);
}
