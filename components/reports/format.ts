import { fmtValue } from '@/lib/reports/export';
import type { Card } from '@/lib/reports/types';

export const compactVnd = (n: number) => (Math.abs(n) >= 1e9 ? `${+(n / 1e9).toFixed(2)} tỷ` : Math.abs(n) >= 1e6 ? `${+(n / 1e6).toFixed(1)} triệu` : `${n.toLocaleString('vi-VN')} ₫`);
export const showCard = (c: Pick<Card, 'value' | 'format'>) => (c.value === null ? '—' : c.format === 'vnd' ? compactVnd(c.value) : fmtValue(c.value, c.format));
export const showPrev = (c: Pick<Card, 'prev' | 'format'>) => (c.prev === undefined || c.prev === null ? null : c.format === 'vnd' ? compactVnd(c.prev) : fmtValue(c.prev, c.format));
