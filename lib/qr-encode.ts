// Bộ tạo mã QR (byte mode, mức sửa lỗi M, phiên bản 1–10) và ghi ảnh PNG, không phụ thuộc thư viện ngoài.
import { deflateSync } from 'node:zlib';

// [mã sửa lỗi mỗi khối, [số khối nhóm 1, byte dữ liệu nhóm 1], [số khối nhóm 2, byte dữ liệu nhóm 2]] — mức M
const EC_M: Record<number, [number, number, number, number, number]> = {
  1: [10, 1, 16, 0, 0], 2: [16, 1, 28, 0, 0], 3: [26, 1, 44, 0, 0], 4: [18, 2, 32, 0, 0], 5: [24, 2, 43, 0, 0],
  6: [16, 4, 27, 0, 0], 7: [18, 4, 31, 0, 0], 8: [22, 2, 38, 2, 39], 9: [22, 3, 36, 2, 37], 10: [26, 4, 43, 1, 44],
};
const ALIGN: Record<number, number[]> = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50] };

const EXP = new Array<number>(512), LOG = new Array<number>(256);
(() => { let x = 1; for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; } for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]; })();
const gmul = (a: number, b: number) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]]);
function rsGenerator(n: number): number[] { let g = [1]; for (let i = 0; i < n; i++) { const next = new Array<number>(g.length + 1).fill(0); g.forEach((c, j) => { next[j] ^= gmul(c, 1); next[j + 1] ^= gmul(c, EXP[i]); }); g = next; } return g; }
function rsRemainder(data: number[], n: number): number[] {
  const gen = rsGenerator(n), rem = new Array<number>(n).fill(0);
  for (const b of data) { const f = b ^ rem.shift()!; rem.push(0); if (f) for (let i = 0; i < n; i++) rem[i] ^= gmul(gen[i + 1], f); }
  return rem;
}

function bchFormat(data: number) { let v = data << 10; for (let i = 14; i >= 10; i--) if ((v >> i) & 1) v ^= 0x537 << (i - 10); return ((data << 10) | v) ^ 0x5412; }
function bchVersion(ver: number) { let v = ver << 12; for (let i = 17; i >= 12; i--) if ((v >> i) & 1) v ^= 0x1f25 << (i - 12); return (ver << 12) | v; }

const MASKS: ((r: number, c: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (_r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

function penalty(m: boolean[][]): number {
  const n = m.length; let p = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < n; i++) {
      let run = 1;
      for (let j = 1; j < n; j++) {
        const a = pass ? m[j][i] : m[i][j], b = pass ? m[j - 1][i] : m[i][j - 1];
        if (a === b) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1;
      }
    }
  }
  for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++) { const v = m[r][c]; if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) p += 3; }
  const pat = [true, false, true, true, true, false, true, false, false, false, false], pat2 = [...pat].reverse();
  const match = (get: (k: number) => boolean, a: boolean[]) => a.every((v, k) => get(k) === v);
  for (let i = 0; i < n; i++) for (let j = 0; j <= n - 11; j++) {
    if (match(k => m[i][j + k], pat) || match(k => m[i][j + k], pat2)) p += 40;
    if (match(k => m[j + k][i], pat) || match(k => m[j + k][i], pat2)) p += 40;
  }
  let dark = 0; for (const row of m) for (const v of row) if (v) dark++;
  p += Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
  return p;
}

/** Trả về ma trận QR (true = ô đen). Ném lỗi nếu dữ liệu quá dài (tối đa phiên bản 10). */
export function qrMatrix(text: string): boolean[][] {
  const bytes = [...Buffer.from(text, 'utf8')];
  let ver = 0;
  for (let v = 1; v <= 10; v++) { const [, g1, d1, g2, d2] = EC_M[v]; const cap = g1 * d1 + g2 * d2, head = 4 + (v < 10 ? 8 : 16); if (head + bytes.length * 8 <= cap * 8) { ver = v; break; } }
  if (!ver) throw new Error('Dữ liệu QR quá dài.');
  const [eccLen, g1, d1, g2, d2] = EC_M[ver], capacity = g1 * d1 + g2 * d2;
  const bits: number[] = []; const push = (val: number, len: number) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
  push(0b0100, 4); push(bytes.length, ver < 10 ? 8 : 16); bytes.forEach(b => push(b, 8));
  push(0, Math.min(4, capacity * 8 - bits.length)); while (bits.length % 8) bits.push(0);
  const data: number[] = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let pad = 0xec; data.length < capacity; pad ^= 0xec ^ 0x11) data.push(pad);
  const blocks: { d: number[]; e: number[] }[] = []; let off = 0;
  for (let i = 0; i < g1 + g2; i++) { const len = i < g1 ? d1 : d2, d = data.slice(off, off + len); off += len; blocks.push({ d, e: rsRemainder(d, eccLen) }); }
  const out: number[] = []; const maxD = Math.max(d1, d2);
  for (let i = 0; i < maxD; i++) blocks.forEach(b => { if (i < b.d.length) out.push(b.d[i]); });
  for (let i = 0; i < eccLen; i++) blocks.forEach(b => out.push(b.e[i]));

  const n = 17 + 4 * ver, m = Array.from({ length: n }, () => new Array<boolean>(n).fill(false)), fn = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  const set = (r: number, c: number, v: boolean) => { m[r][c] = v; fn[r][c] = true; };
  const finder = (r0: number, c0: number) => { for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) { const rr = r0 + r, cc = c0 + c; if (rr < 0 || cc < 0 || rr >= n || cc >= n) continue; set(rr, cc, r >= 0 && r <= 6 && c >= 0 && c <= 6 && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4))); } };
  finder(0, 0); finder(0, n - 7); finder(n - 7, 0);
  for (let i = 8; i < n - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const ap = ALIGN[ver];
  for (const r of ap) for (const c of ap) { if ((r === 6 && c === 6) || (r === 6 && c === ap[ap.length - 1]) || (c === 6 && r === ap[ap.length - 1])) continue; for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) set(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1); }
  const reserve = () => { for (let i = 0; i < 9; i++) { fn[8][i] = true; fn[i][8] = true; } for (let i = 0; i < 8; i++) { fn[8][n - 1 - i] = true; fn[n - 1 - i][8] = true; } };
  reserve(); set(n - 8, 8, true);
  if (ver >= 7) { for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { fn[i][n - 11 + j] = true; fn[n - 11 + j][i] = true; } }

  const dataBits: number[] = []; out.forEach(b => push2(dataBits, b, 8)); function push2(a: number[], v: number, l: number) { for (let i = l - 1; i >= 0; i--) a.push((v >> i) & 1); }
  const place = (mask: number) => {
    const g = m.map(r => r.slice()); let k = 0, up = true;
    for (let c = n - 1; c > 0; c -= 2) {
      if (c === 6) c--;
      for (let i = 0; i < n; i++) { const r = up ? n - 1 - i : i; for (let d = 0; d < 2; d++) { const cc = c - d; if (fn[r][cc]) continue; const bit = k < dataBits.length ? dataBits[k] === 1 : false; k++; g[r][cc] = bit !== MASKS[mask](r, cc); } }
      up = !up;
    }
    const f = bchFormat((0b00 << 3) | mask);
    for (let i = 0; i < 15; i++) {
      const bit = ((f >> i) & 1) === 1;
      if (i < 6) g[i][8] = bit; else if (i < 8) g[i + 1][8] = bit; else g[n - 15 + i][8] = bit;
      if (i < 8) g[8][n - 1 - i] = bit; else if (i < 9) g[8][15 - i] = bit; else g[8][14 - i] = bit;
    }
    g[n - 8][8] = true;
    if (ver >= 7) { const v = bchVersion(ver); for (let i = 0; i < 18; i++) { const bit = ((v >> i) & 1) === 1, a = Math.floor(i / 3), b = i % 3; g[a][n - 11 + b] = bit; g[n - 11 + b][a] = bit; } }
    return g;
  };
  let best = place(0), bestP = penalty(best);
  for (let mk = 1; mk < 8; mk++) { const g = place(mk), p = penalty(g); if (p < bestP) { best = g; bestP = p; } }
  return best;
}

const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = CRC_T[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type: string, data: Buffer) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type, 'ascii'), data]), crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); };

/** Ảnh PNG đen trắng 8-bit; scale = số điểm ảnh mỗi ô, quiet = viền trắng (số ô). */
export function qrPng(text: string, scale = 8, quiet = 4): Buffer {
  const m = qrMatrix(text), size = (m.length + quiet * 2) * scale, raw = Buffer.alloc((size + 1) * size, 255);
  for (let y = 0; y < size; y++) {
    raw[y * (size + 1)] = 0; const my = Math.floor(y / scale) - quiet;
    for (let x = 0; x < size; x++) { const mx = Math.floor(x / scale) - quiet; if (my >= 0 && mx >= 0 && my < m.length && mx < m.length && m[my][mx]) raw[y * (size + 1) + 1 + x] = 0; }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
