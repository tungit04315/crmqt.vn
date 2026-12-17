'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { addCare, listHistory } from '@/lib/leads';
import { ApiError } from '@/lib/api';
import { CARE_TYPES, HISTORY_META, type CareType } from '@/lib/lead-core';
import Timeline, { type TimelineItem } from '@/components/ui/HistoryTimeline';
import { Section } from '@/components/ui/Info';
import { Alert, area, inp, newRequestId } from '@/components/ui/form';

/** `version` đổi mỗi khi trang chi tiết tải lại Lead → lịch sử được nạp lại theo. */
export default function LeadCare({ leadId, version }: { leadId: string; version: number }) {
  const [items, setItems] = useState<TimelineItem[] | null>(null), [type, setType] = useState<CareType>('call'), [content, setContent] = useState('');
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null), requestId = useRef(newRequestId());
  const load = useCallback(() => listHistory(leadId).then(setItems).catch((e: unknown) => setErr(e instanceof ApiError ? e.message : 'Không tải được lịch sử.')), [leadId]);
  useEffect(() => { void load(); }, [load, version]);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (busy || !content.trim()) return; setBusy(true); setErr(null);
    try { await addCare(leadId, type, content.trim(), requestId.current); requestId.current = newRequestId(); setContent(''); await load(); }
    catch (x) { setErr(x instanceof ApiError ? x.message : 'Không lưu được.'); } finally { setBusy(false); }
  }
  return (<Section title="Lịch sử chăm sóc">
    <form onSubmit={submit} className="mb-5 space-y-2">
      <select aria-label="Loại chăm sóc" className={inp} value={type} onChange={e => setType(e.target.value as CareType)}>{Object.entries(CARE_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      <textarea aria-label="Nội dung chăm sóc" className={area} maxLength={2000} placeholder="Đã trao đổi gì với khách? Bước tiếp theo là gì?" value={content} onChange={e => setContent(e.target.value)} />
      <div className="flex justify-end"><button disabled={busy || !content.trim()} className="h-9 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white disabled:opacity-50">{busy ? 'Đang lưu…' : 'Thêm vào lịch sử'}</button></div></form>
    {err && <Alert>{err}</Alert>}
    {items === null ? !err && <p className="text-sm text-slate-500">Đang tải…</p> : <Timeline items={items} meta={HISTORY_META} />}
  </Section>);
}
