'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { notify } from '@/components/ui/notify';
import type { StoredTemplate } from '@/lib/contract-template/core';
import { errMsg } from './ui';

export default function TemplateList() {
  const [items, setItems] = useState<StoredTemplate[] | null>(null); const [can, setCan] = useState(false); const [err, setErr] = useState<string | null>(null);
  const load = useCallback(() => { api<{ items: StoredTemplate[]; can: { manage: boolean } }>('/api/contract-templates').then(r => { setItems(r.items); setCan(r.can.manage); }).catch(e => setErr(errMsg(e, 'Không tải được danh sách mẫu.'))); }, []);
  useEffect(load, [load]);
  async function toggle(t: StoredTemplate) { try { await api(`/api/contract-templates/${t.id}/status`, { method: 'POST', json: { status: t.status === 'active' ? 'archived' : 'active' } }); notify.success(t.status === 'active' ? 'Đã ngừng sử dụng mẫu.' : 'Đã bật lại mẫu.'); load(); } catch (e) { notify.error(errMsg(e)); } }
  if (err) return <p className="text-sm text-red-500">{err}</p>;
  if (!items) return <p className="text-sm text-slate-500">Đang tải…</p>;
  return (<div className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><h1 className="text-2xl font-bold text-slate-900">Mẫu hợp đồng</h1>
    <p className="text-sm text-slate-500">Tự tạo loại hợp đồng mới cho dịch vụ mới. Hợp đồng Web, SEO, Tích xanh vẫn dùng mẫu có sẵn của hệ thống.</p></div>
    {can && <Link href="/settings/contract-templates/new" className="inline-flex h-10 items-center rounded-md bg-blue-600 px-4 text-sm font-medium text-white">+ Tạo mẫu mới</Link>}</div>
    {items.length === 0 ? <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">Chưa có mẫu nào.{can ? ' Bấm “Tạo mẫu mới” để bắt đầu.' : ''}</p>
      : <div className="grid gap-3 md:grid-cols-2">{items.map(t => <div key={t.id} className={`rounded-xl border bg-white p-4 shadow-sm ${t.status === 'archived' ? 'border-slate-200 opacity-70' : 'border-slate-200'}`}>
        <div className="flex items-start justify-between gap-2"><div><h2 className="font-semibold text-slate-900">{t.name}</h2><p className="text-xs text-slate-500">Mã {t.code} · phiên bản {t.version} · {t.fields.length} trường · {t.sections.length} điều/phụ lục</p></div>
          {t.status === 'archived' && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">Ngừng dùng</span>}</div>
        {t.description && <p className="mt-1 text-sm text-slate-600">{t.description}</p>}
        {can && <div className="mt-3 flex gap-2 text-sm"><Link href={`/settings/contract-templates/${t.id}`} className="rounded-md border border-slate-200 px-3 py-1.5 hover:bg-slate-50">Sửa</Link><button type="button" onClick={() => toggle(t)} className="rounded-md border border-slate-200 px-3 py-1.5 hover:bg-slate-50">{t.status === 'active' ? 'Ngừng sử dụng' : 'Bật lại'}</button></div>}</div>)}</div>}</div>);
}
