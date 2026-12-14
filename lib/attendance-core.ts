// Chấm công — HÀM THUẦN: giờ Việt Nam (UTC+7), khoảng cách GPS, ngày công từ giờ vào/ra theo cấu hình.
import type { PayrollSettings } from './payroll-core';

const VN = 7 * 3600_000;
export const vnDate = (ms: number) => new Date(ms + VN).toISOString().slice(0, 10);
export const vnMinutes = (ms: number) => { const d = new Date(ms + VN); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
export const vnTime = (ms: number) => new Date(ms + VN).toISOString().slice(11, 16);
const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Khoảng cách (mét) giữa hai tọa độ — công thức haversine. */
export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000, r = (x: number) => x * Math.PI / 180, dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}
export interface Geo { lat: number; lng: number; accuracy: number | null }
export function parseGeo(raw: unknown): Geo | null {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, lat = Number(b.lat), lng = Number(b.lng), acc = b.accuracy == null ? null : Number(b.accuracy);
  if (typeof b.lat === 'undefined' || typeof b.lng === 'undefined' || !(lat >= -90 && lat <= 90) || !(lng >= -180 && lng <= 180)) return null;
  return { lat, lng, accuracy: acc != null && Number.isFinite(acc) && acc >= 0 ? Math.round(acc) : null };
}
/** Số phút đi trễ so với giờ vào + phút được bỏ qua. */
export const lateMinutes = (s: PayrollSettings, inMs: number) => Math.max(0, vnMinutes(inMs) - toMin(s.workStart) - s.graceMinutes);
/** Ngày công: đủ giờ → 1, đủ nửa → 0,5, còn lại 0. Chưa ra ca → 0 (chờ bổ sung). */
export function workUnits(s: PayrollSettings, inMs: number, outMs: number | null): { hours: number; units: number } {
  if (outMs == null || outMs <= inMs) return { hours: 0, units: 0 };
  const hours = Math.round((outMs - inMs) / 360000) / 10;
  return { hours, units: hours >= s.fullDayHours ? 1 : hours >= s.halfDayHours ? 0.5 : 0 };
}
export const parseMonth = (m: unknown) => (typeof m === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : null);
