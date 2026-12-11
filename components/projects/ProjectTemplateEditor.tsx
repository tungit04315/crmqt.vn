'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { notify } from '@/components/ui/notify';
import { Alert, area } from '@/components/ui/form';
import { DEFAULT_TEMPLATES, TPL_KINDS, TPL_LABEL, templateToText, textToTemplate, type Templates, type TplKind } from '@/lib/project-core';
import { btn, errMsg } from './ui';

type Data = { templates: Templates; defaults: Templates; can: { edit: boolean } };
const HELP = '## Tên giai đoạn | tỷ trọng thời gian (%)\n- Tên công việc 1\n- Tên công việc 2';
/** Chỉnh mẫu giai đoạn và công việc cho từng loại dịch vụ. Mỗi giai đoạn bắt đầu bằng "## Tên | %", mỗi công việc là một dòng bắt đầu bằng "- ". */
export default function ProjectTemplateEditor() {
  const [data, setData] = useState<Data | null>(null), [err, setErr] = useState<string | null>(null), [text, setText] = useState<Record<TplKind, string> | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => { api<Data>('/api/projects/templates').then(d => { setData(d); setText(Object.fromEntries(TPL_KINDS.map(k => [k, templateToText(d.templates[k])])) as Record<TplKind, string>); }).catch(e => setErr(errMsg(e, 'Không tải được mẫu dự án.'))); }, []);
  async function save() {
    if (!text) return; setErr(null); const out = {} as Templates;
    for (const k of TPL_KINDS) { const r = textToTemplate(text[k]); if (!r.ok) { setErr(`${TPL_LABEL[k]}: ${r.error}`); return; } out[k] = r.value; }
    setBusy(true); try { const r = await api<{ templates: Templates }>('/api/projects/templates', { method: 'PUT', json: out }); notify.success('Đã lưu mẫu dự án.'); setText(Object.fromEntries(TPL_KINDS.map(k => [k, templateToText(r.templates[k])])) as Record<TplKind, string>); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  }
  if (err && !data) return <Alert>{err}</Alert>;
  if (!data || !text) return <p className="text-sm text-slate-500">Đang tải…</p>;
  const edit = data.can.edit;
  return (<div className="space-y-4"><div><h1 className="text-xl font-bold text-slate-900">Mẫu dự án triển khai</h1>
    <p className="text-sm text-slate-500">Giai đoạn và công việc được tạo sẵn khi lập dự án từ hợp đồng Web, SEO hoặc Tích xanh. Hạn mỗi giai đoạn chia theo tỷ trọng thời gian.{!edit && ' Bạn chỉ có quyền xem.'}</p></div>
    {err && <Alert>{err}</Alert>}
    <div className="grid gap-4 lg:grid-cols-3">{TPL_KINDS.map(k => (<div key={k} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="mb-2 flex items-center justify-between"><h2 className="text-sm font-semibold text-slate-900">{TPL_LABEL[k]}</h2>
      {edit && <button type="button" onClick={() => setText(t => ({ ...t!, [k]: templateToText(DEFAULT_TEMPLATES[k]) }))} className="text-xs text-blue-600 hover:underline">Khôi phục mặc định</button>}</div>
      <textarea className={`${area} h-96 font-mono text-xs leading-relaxed`} readOnly={!edit} spellCheck={false} value={text[k]} onChange={e => setText(t => ({ ...t!, [k]: e.target.value }))} /></div>))}</div>
    <p className="whitespace-pre-line rounded-lg bg-slate-50 p-3 font-mono text-xs text-slate-500">Cú pháp:{'\n'}{HELP}</p>
    {edit && <div className="flex justify-end"><button disabled={busy} onClick={save} className={`${btn} bg-blue-600 text-white`}>{busy ? 'Đang lưu…' : 'Lưu mẫu'}</button></div>}</div>);
}
