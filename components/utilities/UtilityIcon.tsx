'use client';
import { useState } from 'react';
import { faviconOf } from '@/lib/utilities-core';

const TILES = ['bg-blue-100 text-blue-700', 'bg-emerald-100 text-emerald-700', 'bg-amber-100 text-amber-700', 'bg-violet-100 text-violet-700', 'bg-rose-100 text-rose-700', 'bg-cyan-100 text-cyan-700'];
const tileOf = (s: string) => TILES[[...s].reduce((a, ch) => a + ch.charCodeAt(0), 0) % TILES.length];

/** Biểu tượng website lấy từ đường link; không tải được thì hiện chữ cái đầu của tên trên nền màu. */
export default function UtilityIcon({ name, url, size = 40 }: { name: string; url: string; size?: number }) {
  const [failed, setFailed] = useState(false), src = faviconOf(url);
  const box = { width: size, height: size };
  if (!src || failed) return <span style={box} className={`grid shrink-0 place-items-center rounded-xl text-sm font-bold ${tileOf(name)}`}>{(name.trim()[0] ?? '?').toUpperCase()}</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <span style={box} className="grid shrink-0 place-items-center rounded-xl bg-white ring-1 ring-slate-200"><img src={src} alt="" width={size * 0.6} height={size * 0.6} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="object-contain" /></span>;
}
