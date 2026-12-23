'use client';
import { useState } from 'react';
import { Settings2 } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { notify } from '@/components/ui/notify';
import { Modal } from '@/components/ui/Modal';
import { Alert, L, inp, newRequestId } from '@/components/ui/form';
import { UTIL_STATUS, UTIL_STATUS_LABEL, normalizeUrl, parseUtilityInput, type CategoryDto, type UtilityDto } from '@/lib/utilities-core';
import UtilityIcon from './UtilityIcon';

/** Thêm / sửa một tiện ích. Dùng chính parseUtilityInput của máy chủ để báo lỗi tại chỗ. */
export default function UtilityForm({ initial, categories, onClose, onSaved, onManageCategories }: { initial?: UtilityDto; categories: CategoryDto[]; onClose: () => void; onSaved: () => void; onManageCategories: () => void }) {
  const [requestId] = useState(newRequestId);
  const [name, setName] = useState(initial?.name ?? ''), [url, setUrl] = useState(initial?.url ?? ''), [description, setDescription] = useState(initial?.description ?? '');
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? categories[0]?.id ?? ''), [status, setStatus] = useState(initial?.status ?? 'active');
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const norm = normalizeUrl(url);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (busy) return;
    const body = { name, url, description, categoryId, status }, chk = parseUtilityInput(body); if (!chk.ok) { setErr(chk.error); return; }
    setErr(''); setBusy(true);
    try {
      if (initial) await api(`/api/utilities/${initial.id}`, { method: 'PATCH', json: body }); else await api('/api/utilities', { method: 'POST', json: { ...body, requestId } });
      notify.success(initial ? `Đã cập nhật tiện ích “${name.trim()}”.` : `Đã thêm tiện ích “${name.trim()}”.`); onSaved();
    } catch (x) { const m = x instanceof ApiError ? x.message : 'Có lỗi xảy ra. Vui lòng thử lại.'; setErr(m); notify.error(m, 'Không lưu được tiện ích'); setBusy(false); }
  }
  return (<Modal title={initial ? 'Sửa tiện ích' : 'Thêm tiện ích'} onClose={onClose}>
    <form onSubmit={submit} className="space-y-4">
      {err && <Alert>{err}</Alert>}
      <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3"><UtilityIcon name={name || '?'} url={norm.ok ? norm.value : ''} size={44} />
        <div className="min-w-0 text-xs text-slate-500">Biểu tượng tự lấy từ website của đường link.<div className="truncate font-medium text-slate-700">{name.trim() || 'Tên tiện ích'}</div></div></div>
      <L t="Tên tiện ích *"><input autoFocus maxLength={80} value={name} onChange={e => setName(e.target.value)} placeholder="Ví dụ: Google Drive" className={inp} /></L>
      <L t="Đường link *" hint="Có thể gõ thiếu https://, hệ thống tự thêm."><input value={url} onChange={e => setUrl(e.target.value)} inputMode="url" placeholder="drive.google.com" className={inp} /></L>
      <div className="grid gap-4 sm:grid-cols-2">
        <L t="Danh mục *"><div className="flex gap-2"><select value={categoryId} onChange={e => setCategoryId(e.target.value)} className={inp}>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <button type="button" onClick={onManageCategories} aria-label="Quản lý danh mục" title="Quản lý danh mục" className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50"><Settings2 size={16} /></button></div></L>
        <L t="Trạng thái"><select value={status} onChange={e => setStatus(e.target.value as typeof status)} className={inp}>{UTIL_STATUS.map(s => <option key={s} value={s}>{UTIL_STATUS_LABEL[s]}</option>)}</select></L></div>
      <L t="Mô tả" hint={`${description.length}/200 — hiện dưới tên tiện ích`}><input maxLength={200} value={description} onChange={e => setDescription(e.target.value)} placeholder="Ví dụ: Lưu trữ và chia sẻ tài liệu" className={inp} /></L>
      <div className="flex justify-end gap-2 pt-1"><button type="button" onClick={onClose} className="h-10 rounded-lg border border-slate-200 px-4 text-sm hover:bg-slate-50">Hủy</button>
        <button disabled={busy} className="h-10 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">{busy ? 'Đang lưu…' : initial ? 'Lưu thay đổi' : 'Thêm tiện ích'}</button></div>
    </form></Modal>);
}
