// Tự đăng xuất khi không thao tác: tính trạng thái theo MỐC THỜI GIAN thực (Date.now), nên máy ngủ/đóng nắp rồi mở lại vẫn đăng xuất đúng hạn.
export const DEFAULT_IDLE_MINUTES = 30, WARN_SECONDS = 60, MIN_IDLE_MINUTES = 2, MAX_IDLE_MINUTES = 480;
export type IdleState = { phase: 'active' } | { phase: 'warn'; remaining: number } | { phase: 'expired' };

/** Số phút không thao tác cho phép; giá trị sai/ngoài khoảng → mặc định hoặc kẹp về giới hạn. */
export function idleMinutes(v: unknown): number {
  const n = typeof v === 'string' ? Number(v.trim()) : typeof v === 'number' ? v : NaN;
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_IDLE_MINUTES;
  return Math.min(MAX_IDLE_MINUTES, Math.max(MIN_IDLE_MINUTES, Math.floor(n)));
}
/** Pha hiện tại: đang dùng / đếm ngược (còn `remaining` giây) / hết hạn. `last` = lần thao tác cuối (ms). */
export function idleState(now: number, last: number, idleMin: number, warnSec = WARN_SECONDS): IdleState {
  const idleMs = idleMin * 60_000, warnMs = Math.min(warnSec * 1000, idleMs), since = Math.max(0, now - last);
  if (since >= idleMs) return { phase: 'expired' };
  if (since >= idleMs - warnMs) return { phase: 'warn', remaining: Math.ceil((idleMs - since) / 1000) };
  return { phase: 'active' };
}
