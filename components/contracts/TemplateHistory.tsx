'use client';
import { useCallback, useEffect, useState } from 'react';
import { History, RotateCcw } from 'lucide-react';
import { api } from '@/lib/api';
import { notify } from '@/components/ui/notify';
import type { TemplateHistory as H } from '@/lib/server/contract-templates';
import { errMsg } from './ui';

const ACTION: Record<H['action'], string> = { create: 'Tạo mẫu', update: 'Chỉnh sửa', archive: 'Ngừng sử dụng', unarchive: 'Bật lại', restore: 'Khôi phục' };
const when = (iso: string) => (iso ? new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour12: false }) : '');

/** Nhật ký thay đổi của mẫu + khôi phục phiên bản cũ (chỉ Giám đốc/Quản trị). Hợp đồng đã tạo không bị ảnh hưởng khi khôi phục. */
export default function TemplateHistory({ id, currentVersion }: { id: string; currentVersion?: number }) {
  const [items, setItems] = useState<H[] | null>(null); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(0);
  const load = useCallback(() => { api<{ items: H[] }>(`/api/contract-templates/${id}/history`).then(r => setItems(r.items)).catch(e => setErr(errMsg(e, 'Không tải được nhật ký.'))); }, [id]);
  useEffect(load, [load]);
  async function restore(v: number) {
    if (busy || !window.confirm(`Khôi phục nội dung phiên bản ${v}? Hệ thống sẽ tạo phiên bản mới có nội dung như phiên bản ${v}. Hợp đồng đã tạo không bị ảnh hưởng.`)) return; setBusy(v);
    try { await api(`/api/contract-templates/${id}/restore`, { method: 'POST', json: { version: v } }); notify.success(`Đã khôi phục phiên bản ${v}.`); window.location.reload(); }
    catch (e) { notify.error(errMsg(e), 'Khôi phục thất bại'); setBusy(0); }
  }
  return (<section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><h2 className="flex items-center gap-2 font-semibold text-slate-900"><History size={16} />5. Lịch sử thay đổi{currentVersion ? <span className="text-xs font-normal text-slate-500">(đang ở phiên bản {currentVersion})</span> : null}</h2>
    {err ? <p className="text-sm text-red-500">{err}</p> : !items ? <p className="text-sm text-slate-500">Đang tải…</p> : items.length === 0 ? <p className="text-sm text-slate-500">Chưa có lịch sử.</p>
      : <ul className="divide-y divide-slate-100">{items.map(h => <li key={h.id} className="flex flex-wrap items-start justify-between gap-2 py-2 text-sm">
        <div className="min-w-0"><div><b>v{h.version}</b> · {ACTION[h.action] ?? h.action} · <span className="text-slate-500">{h.byName} · {when(h.at)}</span></div>
          {h.changes.length > 0 && <ul className="mt-0.5 list-disc pl-5 text-xs text-slate-600">{h.changes.slice(0, 8).map((x, i) => <li key={i}>{x}</li>)}{h.changes.length > 8 && <li>… và {h.changes.length - 8} thay đổi khác</li>}</ul>}</div>
        {(h.action === 'create' || h.action === 'update' || h.action === 'restore') && h.version !== currentVersion && <button type="button" disabled={!!busy} onClick={() => restore(h.version)} className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 px-2.5 text-xs hover:bg-slate-50 disabled:opacity-50"><RotateCcw size={12} />Khôi phục</button>}</li>)}</ul>}</section>);
}
