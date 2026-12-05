'use client';
// Trạng thái thông báo dùng chung cho chuông và trang Thông báo: tự làm mới định kỳ / khi quay lại tab / khi nơi khác thay đổi.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import type { NotificationDto } from '@/lib/server/notifications';

export type { NotificationDto };
interface State { items: NotificationDto[]; unread: number; loading: boolean; error: boolean; syncError: boolean }
const EVT = 'crm:notifications-changed';
const POLL_MS = 120_000;

export function useNotifications(limit = 50, enabled = true) {
  const [s, setS] = useState<State>({ items: [], unread: 0, loading: true, error: false, syncError: false });
  const seq = useRef(0);
  const load = useCallback(async (refresh = false) => {
    const my = ++seq.current;
    try {
      const r = await api<{ items: NotificationDto[]; unread: number; syncError: boolean }>(`/api/notifications?limit=${limit}${refresh ? '&refresh=1' : ''}`);
      if (my === seq.current) setS({ items: r.items, unread: r.unread, loading: false, error: false, syncError: r.syncError });
    } catch { if (my === seq.current) setS(p => ({ ...p, loading: false, error: true })); }
  }, [limit]);
  useEffect(() => {
    if (!enabled) return;
    const first = setTimeout(() => void load(), 0), again = setTimeout(() => void load(), 4000), // lần đầu: bộ đồng bộ có thể còn đang chạy ở yêu cầu khác
       tick = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, POLL_MS);
    const vis = () => { if (document.visibilityState === 'visible') void load(); }, ext = () => void load();
    document.addEventListener('visibilitychange', vis); window.addEventListener(EVT, ext);
    return () => { clearTimeout(first); clearTimeout(again); clearInterval(tick); document.removeEventListener('visibilitychange', vis); window.removeEventListener(EVT, ext); };
  }, [enabled, load]);
  const act = useCallback(async (body: { action: 'read' | 'unread' | 'dismiss'; ids?: string[]; all?: boolean }) => {
    // Cập nhật lạc quan rồi đồng bộ lại để chuông và trang luôn khớp nhau.
    setS(p => {
      const hit = (id: string) => body.all || body.ids?.includes(id);
      const items = body.action === 'dismiss' ? p.items.filter(n => !hit(n.id)) : p.items.map(n => (hit(n.id) ? { ...n, read: body.action === 'read' } : n));
      return { ...p, items, unread: items.filter(n => !n.read).length };
    });
    try { await api('/api/notifications', { method: 'POST', json: body }); } finally { window.dispatchEvent(new Event(EVT)); await load(); }
  }, [load]);
  return { ...s, reload: load, act };
}
