'use client';
import { useEffect, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyEvent } from 'react';
import { CircleCheck, CircleHelp, CircleX, Info, TriangleAlert, X } from 'lucide-react';
import { useTilt } from './useTilt';

/**
 * Trung tâm popup thông báo (kính VisionOS) — dùng được ở mọi nơi trong code client, không cần hook:
 *   notify.success('Đã lưu khách hàng');  notify.error(e.message, 'Không lưu được');
 *   if (await confirmDialog({ title: '…', message: '…', danger: true })) { … }   // thay cho window.confirm
 *   if (await confirmDelete('khách hàng A')) { … }
 *   const reason = await promptDialog({ title: '…', message: '…' });   // thay cho window.prompt; null nếu hủy
 * Cần gắn <NotifyHost /> một lần ở app/layout.tsx. Chưa gắn thì confirmDialog/promptDialog quay về window.confirm/prompt.
 */
export type NotifyKind = 'success' | 'error' | 'warning' | 'info';
export interface ConfirmOptions { title?: string; message: string; confirmText?: string; cancelText?: string; danger?: boolean }
interface ToastItem { id: number; kind: NotifyKind; title: string; message: string; ms?: number }
export interface PromptOptions { title: string; message?: string; placeholder?: string; confirmText?: string; cancelText?: string; initial?: string; required?: boolean; multiline?: boolean }
interface Ask { id: number; opts: ConfirmOptions; prompt?: PromptOptions; resolve: (v: boolean | string | null) => void }
interface State { toasts: ToastItem[]; asks: Ask[] }

const EMPTY: State = { toasts: [], asks: [] };
let state = EMPTY, seq = 0, hosts = 0;
const subs = new Set<() => void>();
function setState(next: Partial<State>) { state = { ...state, ...next }; subs.forEach(f => f()); }
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

const META: Record<NotifyKind, { title: string; ms: number; tile: string; Icon: typeof Info }> = {
  success: { title: 'Thành công', ms: 3500, tile: 'bg-emerald-500/20 text-emerald-300', Icon: CircleCheck },
  error: { title: 'Có lỗi xảy ra', ms: 7000, tile: 'bg-rose-500/20 text-rose-300', Icon: CircleX },
  warning: { title: 'Lưu ý', ms: 5000, tile: 'bg-amber-500/20 text-amber-300', Icon: TriangleAlert },
  info: { title: 'Thông báo', ms: 4000, tile: 'bg-cyan-500/20 text-cyan-300', Icon: Info },
};

function push(kind: NotifyKind, message: string, title?: string, ms?: number) {
  if (!message || state.toasts.some(t => t.kind === kind && t.message === message)) return; // không nhân bản thông báo giống hệt đang hiển thị
  setState({ toasts: [...state.toasts, { id: ++seq, kind, message, title: title ?? META[kind].title, ms }].slice(-4) });
}
export const notify = {
  success: (message: string, title?: string, ms?: number) => push('success', message, title, ms),
  error: (message: string, title?: string, ms?: number) => push('error', message, title, ms),
  warning: (message: string, title?: string, ms?: number) => push('warning', message, title, ms), // ms: tự đóng sau ms mili-giây (mặc định theo loại)
  info: (message: string, title?: string, ms?: number) => push('info', message, title, ms),
};
const dismiss = (id: number) => setState({ toasts: state.toasts.filter(t => t.id !== id) });

/** Hộp xác nhận. Chuỗi thuần bắt đầu bằng "Xóa"/"Hủy" tự dùng kiểu nguy hiểm (nút đỏ); muốn kiểm soát thì truyền ConfirmOptions. */
export function confirmDialog(o: string | ConfirmOptions): Promise<boolean> {
  const opts: ConfirmOptions = typeof o === 'string' ? { message: o, danger: /^(xóa|hủy)\b/i.test(o), confirmText: /^xóa/i.test(o) ? 'Xóa' : undefined } : o;
  if (hosts === 0) return Promise.resolve(window.confirm(opts.message));
  return new Promise<boolean>(resolve => setState({ asks: [...state.asks, { id: ++seq, opts, resolve: v => resolve(v === true) }] }));
}
/** Hộp nhập văn bản (thay window.prompt). Trả về chuỗi đã cắt khoảng trắng, hoặc null nếu người dùng hủy. Mặc định bắt buộc nhập và nhiều dòng. */
export function promptDialog(o: PromptOptions): Promise<string | null> {
  if (hosts === 0) return Promise.resolve(window.prompt(o.message ? `${o.title}\n${o.message}` : o.title, o.initial ?? '')?.trim() || null);
  const opts: ConfirmOptions = { title: o.title, message: o.message ?? '', confirmText: o.confirmText, cancelText: o.cancelText };
  return new Promise<string | null>(resolve => setState({ asks: [...state.asks, { id: ++seq, opts, prompt: o, resolve: v => resolve(typeof v === 'string' ? v : null) }] }));
}
export const confirmDelete = (what: string, note?: string) =>
  confirmDialog({ title: 'Xác nhận xóa', message: `Xóa ${what}?${note ? ` ${note}` : ''}`, confirmText: 'Xóa', danger: true });
function settle(id: number, v: boolean | string | null) {
  const a = state.asks.find(x => x.id === id); if (!a) return;
  setState({ asks: state.asks.filter(x => x.id !== id) }); a.resolve(v);
}

const ring = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300';

function ToastView({ t }: { t: ToastItem }) {
  const m = META[t.kind], [hold, setHold] = useState(false);
  useEffect(() => { if (hold) return; const h = setTimeout(() => dismiss(t.id), t.ms ?? m.ms); return () => clearTimeout(h); }, [hold, t.id, t.ms, m.ms]);
  return (
    <div role={t.kind === 'error' ? 'alert' : 'status'} onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}
      className="spatial-glass spatial-in pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border border-white/20 p-4 text-white backdrop-blur-2xl">
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${m.tile}`}><m.Icon size={20} aria-hidden /></span>
      <div className="min-w-0 flex-1"><p className="text-sm font-bold">{t.title}</p><p className="mt-0.5 break-words text-xs text-slate-300">{t.message}</p></div>
      <button onClick={() => dismiss(t.id)} aria-label="Đóng thông báo" className={`rounded-lg p-1 text-slate-400 transition hover:bg-white/10 hover:text-white ${ring}`}><X size={16} /></button>
    </div>
  );
}

function ConfirmView({ ask }: { ask: Ask }) {
  const { opts, prompt } = ask, danger = !!opts.danger, tid = useId(), did = useId();
  const tilt = useTilt(), okBtn = useRef<HTMLButtonElement>(null), noBtn = useRef<HTMLButtonElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null), inRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(prompt?.initial ?? '');
  const multiline = prompt?.multiline !== false, canOk = !prompt || prompt.required === false || !!text.trim();
  const submit = () => { if (canOk) settle(ask.id, prompt ? text.trim() : true); };
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null, keep = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    (taRef.current ?? inRef.current ?? (danger ? noBtn : okBtn).current)?.focus(); // hộp nhập: focus ô nhập; thao tác nguy hiểm: focus nút Hủy để Enter không xóa nhầm
    const key = (e: KeyboardEvent) => { // pha capture + stopPropagation: Esc/Tab không lọt xuống <Modal> bên dưới
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); settle(ask.id, false); }
      else if (e.key === 'Tab') {
        e.preventDefault(); e.stopPropagation();
        const els = ([taRef.current ?? inRef.current, noBtn.current, okBtn.current] as (HTMLElement | null)[]).filter((x): x is HTMLElement => !!x && !(x as HTMLButtonElement).disabled);
        if (els.length) els[(els.indexOf(document.activeElement as HTMLElement) + (e.shiftKey ? -1 : 1) + els.length) % els.length].focus();
      }
    };
    document.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('keydown', key, true); document.body.style.overflow = keep; prev?.focus?.(); };
  }, [ask.id, danger]);
  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/55 p-4 backdrop-blur-sm" onMouseDown={e => { if (e.target === e.currentTarget) settle(ask.id, false); }}>
      <div className="spatial-in w-full max-w-sm">
        <div ref={tilt} role="alertdialog" aria-modal="true" aria-labelledby={tid} aria-describedby={opts.message ? did : undefined} className="spatial-glass spatial-tilt rounded-3xl border border-white/20 p-8 text-white backdrop-blur-2xl">
          <div className={`mb-4 flex h-12 w-12 items-center justify-center rounded-2xl ${danger ? 'bg-rose-500/20 text-rose-300' : 'bg-cyan-500/20 text-cyan-300'}`}>
            {danger ? <TriangleAlert size={22} aria-hidden /> : <CircleHelp size={22} aria-hidden />}
          </div>
          <h2 id={tid} className="mb-2 text-2xl font-bold">{opts.title ?? (danger ? 'Xác nhận thao tác' : 'Xác nhận')}</h2>
          {opts.message && <p id={did} className={`${prompt ? 'mb-4' : 'mb-6'} text-sm text-slate-300`}>{opts.message}</p>}
          {prompt && (() => {
            const cls = `mb-6 w-full rounded-xl border border-white/20 bg-white/10 p-3 text-sm text-white outline-none placeholder:text-slate-400 focus:border-cyan-300 ${multiline ? 'min-h-[88px] resize-y' : 'h-11'}`;
            const onKeyDown = (e: ReactKeyEvent) => { if (e.key === 'Enter' && (!multiline || e.ctrlKey || e.metaKey)) { e.preventDefault(); submit(); } };
            return multiline
              ? <textarea ref={taRef} value={text} onChange={e => setText(e.target.value)} onKeyDown={onKeyDown} placeholder={prompt.placeholder} aria-label={prompt.placeholder ?? prompt.title} aria-describedby={opts.message ? did : undefined} className={cls} />
              : <input ref={inRef} value={text} onChange={e => setText(e.target.value)} onKeyDown={onKeyDown} placeholder={prompt.placeholder} aria-label={prompt.placeholder ?? prompt.title} aria-describedby={opts.message ? did : undefined} className={cls} />;
          })()}
          <div className="flex justify-end gap-2">
            <button ref={noBtn} type="button" onClick={() => settle(ask.id, false)} className={`rounded-xl border border-white/20 bg-white/10 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-white/20 ${ring}`}>{opts.cancelText ?? 'Hủy'}</button>
            <button ref={okBtn} type="button" disabled={!canOk} onClick={submit} className={`rounded-xl px-5 py-2.5 text-xs font-bold text-slate-950 transition disabled:cursor-not-allowed disabled:opacity-50 ${danger ? 'bg-rose-400 hover:bg-rose-300' : 'bg-cyan-400 hover:bg-cyan-300'} ${ring}`}>{opts.confirmText ?? (danger ? 'Đồng ý' : 'Xác nhận')}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function NotifyHost() {
  const s = useSyncExternalStore(subscribe, () => state, () => EMPTY);
  useEffect(() => { hosts++; return () => { hosts--; }; }, []);
  const ask = s.asks[0];
  return (<>
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[80] flex flex-col items-center gap-3 p-4 sm:items-end" aria-live="polite">{s.toasts.map(t => <ToastView key={t.id} t={t} />)}</div>
    {ask && <ConfirmView key={ask.id} ask={ask} />}
  </>);
}
