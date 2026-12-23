'use client';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { confirmDialog, notify, promptDialog } from '@/components/ui/notify';
import { Modal } from '@/components/ui/Modal';
import { CAT_COLORS, CAT_TONE, type CategoryDto } from '@/lib/utilities-core';

const DOT: Record<string, string> = { blue: 'bg-blue-500', emerald: 'bg-emerald-500', amber: 'bg-amber-500', violet: 'bg-violet-500', rose: 'bg-rose-500', cyan: 'bg-cyan-500', slate: 'bg-slate-400' };
const msg = (e: unknown) => (e instanceof ApiError ? e.message : 'Có lỗi xảy ra. Vui lòng thử lại.');

/** Thêm, đổi tên, đổi màu, xóa danh mục ngay trong trang Tiện ích (không cần menu riêng). */
export default function CategoryManager({ categories, onClose, onChanged }: { categories: CategoryDto[]; onClose: () => void; onChanged: () => void }) {
  const run = async (fn: () => Promise<unknown>, ok?: string) => { try { await fn(); if (ok) notify.success(ok); onChanged(); } catch (e) { notify.error(msg(e)); } };
  const add = async () => { const name = await promptDialog({ title: 'Thêm danh mục', placeholder: 'Tên danh mục', required: true }); if (name) void run(() => api('/api/utilities/categories', { method: 'POST', json: { name } }), 'Đã thêm danh mục.'); };
  const rename = async (c: CategoryDto) => { const name = await promptDialog({ title: 'Đổi tên danh mục', initial: c.name, required: true }); if (name && name !== c.name) void run(() => api(`/api/utilities/categories/${c.id}`, { method: 'PATCH', json: { name } }), 'Đã đổi tên danh mục.'); };
  const del = async (c: CategoryDto) => { if (await confirmDialog({ title: 'Xóa danh mục', message: `Xóa danh mục “${c.name}”? Chỉ xóa được khi danh mục không còn tiện ích.`, danger: true, confirmText: 'Xóa' })) void run(() => api(`/api/utilities/categories/${c.id}`, { method: 'DELETE' }), 'Đã xóa danh mục.'); };
  return (<Modal title="Quản lý danh mục" onClose={onClose}>
    <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">{categories.map(c => (<li key={c.id} className="flex flex-wrap items-center gap-2 p-2.5">
      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${CAT_TONE[c.color]}`}>{c.name}</span><span className="text-xs text-slate-400">{c.count} tiện ích</span>
      <span className="ml-auto flex items-center gap-1" role="group" aria-label={`Màu của ${c.name}`}>{CAT_COLORS.map(k => <button key={k} type="button" aria-label={`Màu ${k}`} aria-pressed={c.color === k} onClick={() => c.color !== k && void run(() => api(`/api/utilities/categories/${c.id}`, { method: 'PATCH', json: { color: k } }))}
        className={`h-4 w-4 rounded-full ${DOT[k]} ${c.color === k ? 'ring-2 ring-slate-900/70 ring-offset-1' : 'opacity-60 hover:opacity-100'}`} />)}</span>
      <button type="button" aria-label={`Đổi tên ${c.name}`} onClick={() => void rename(c)} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-blue-600"><Pencil size={14} /></button>
      <button type="button" aria-label={`Xóa ${c.name}`} onClick={() => void del(c)} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"><Trash2 size={14} /></button></li>))}</ul>
    <div className="flex justify-between pt-3"><button type="button" onClick={() => void add()} className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-dashed border-blue-300 px-3 text-sm font-medium text-blue-700 hover:bg-blue-50"><Plus size={15} />Thêm danh mục</button>
      <button type="button" onClick={onClose} className="h-10 rounded-lg border border-slate-200 px-4 text-sm hover:bg-slate-50">Đóng</button></div></Modal>);
}
