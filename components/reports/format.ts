import { compactVnd, fmtValue } from '@/lib/reports/export';
import type { Card } from '@/lib/reports/types';

export { compactVnd };
export const showCard = (c: Pick<Card, 'value' | 'format'>) => (c.value === null ? '—' : c.format === 'vnd' ? compactVnd(c.value) : fmtValue(c.value, c.format));
export const showPrev = (c: Pick<Card, 'prev' | 'format'>) => (c.prev === undefined || c.prev === null ? null : c.format === 'vnd' ? compactVnd(c.prev) : fmtValue(c.prev, c.format));
