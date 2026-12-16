// Đọc file Excel .xlsx (sheet đầu tiên) không cần thư viện ngoài: .xlsx là file zip chứa XML. Chạy ở trình duyệt (DecompressionStream) và Node.
// Giới hạn: không hỗ trợ zip64, file mã hóa bằng mật khẩu, và file .xls cũ (định dạng nhị phân).
const MAX_ENTRY = 60_000_000; // chặn "zip bomb"
const u16 = (d: DataView, o: number) => d.getUint16(o, true), u32 = (d: DataView, o: number) => d.getUint32(o, true);
const dec = new TextDecoder('utf-8');

export const isZip = (b: Uint8Array) => b.length > 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') throw new Error('Trình duyệt chưa hỗ trợ đọc file Excel. Hãy cập nhật trình duyệt hoặc lưu file thành CSV.');
  const ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter(); void w.write(data as unknown as BufferSource).catch(() => {}); void w.close().catch(() => {});
  const r = ds.readable.getReader(), parts: Uint8Array[] = []; let n = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > MAX_ENTRY) throw new Error('File Excel giải nén quá lớn.'); parts.push(value); }
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}
/** Đọc danh mục file trong zip → bản đồ tên → hàm lấy nội dung. */
export function listZip(buf: Uint8Array): Map<string, () => Promise<Uint8Array>> {
  const d = new DataView(buf.buffer, buf.byteOffset, buf.byteLength); let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) if (u32(d, i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Không đọc được file Excel (không phải .xlsx hợp lệ).');
  const count = u16(d, eocd + 10); let p = u32(d, eocd + 16); const out = new Map<string, () => Promise<Uint8Array>>();
  for (let i = 0; i < count; i++) {
    if (u32(d, p) !== 0x02014b50) throw new Error('File Excel bị hỏng.');
    const flags = u16(d, p + 8), method = u16(d, p + 10), csize = u32(d, p + 20), usize = u32(d, p + 24), nl = u16(d, p + 28), el = u16(d, p + 30), cl = u16(d, p + 32), off = u32(d, p + 42), name = dec.decode(buf.subarray(p + 46, p + 46 + nl));
    if (flags & 1) throw new Error('File Excel có đặt mật khẩu, không đọc được. Hãy bỏ mật khẩu hoặc lưu thành CSV.');
    out.set(name, async () => {
      if (usize > MAX_ENTRY) throw new Error('File Excel giải nén quá lớn.');
      const ln = u16(d, off + 26), le = u16(d, off + 28), start = off + 30 + ln + le, raw = buf.subarray(start, start + csize);
      if (method === 0) return raw; if (method === 8) return inflateRaw(raw); throw new Error('File Excel dùng kiểu nén không hỗ trợ.');
    });
    p += 46 + nl + el + cl;
  }
  return out;
}
/** Một số công cụ (OpenXML SDK, ClosedXML…) ghi XML có tiền tố không gian tên (<x:row>, <x:c>): bỏ tiền tố ở tên thẻ để đọc như thường. */
export const stripNs = (xml: string) => xml.replace(/<(\/?)[A-Za-z_][\w.-]*:(?=[A-Za-z_])/g, '<$1');
const unesc = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (_, e: string) => e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ({ lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" } as Record<string, string>)[e.toLowerCase()]);
const texts = (xml: string) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => unesc(m[1])).join('');
const colIndex = (ref: string) => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
const attr = (tag: string, name: string) => new RegExp(`${name}="([^"]*)"`).exec(tag)?.[1];

export function sharedStrings(xml: string): string[] { return [...xml.matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g)].map(m => texts(m[1])); }
/** Sheet XML → bảng chuỗi. Số được ghi nguyên văn dạng chuỗi (không mất số 0 đầu nếu ô là văn bản; ô số thì Excel đã bỏ số 0). */
export function sheetRows(xml: string, ss: string[]): string[][] {
  const rows: string[][] = [];
  for (const rm of xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const cells: string[] = []; let seq = 0;
    for (const cm of (rm[1] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = attr(cm[1], 'r'), idx = ref ? colIndex(ref) : seq, t = attr(cm[1], 't'), body = cm[2] ?? '', v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
      let val = '';
      if (t === 's') val = ss[Number(v)] ?? ''; else if (t === 'inlineStr') val = texts(body); else if (t === 'str') val = unesc(v ?? ''); else if (t === 'b') val = v === '1' ? 'TRUE' : 'FALSE'; else if (t === 'e') val = '';
      else if (v !== undefined) { val = /^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(v) ? (Math.abs(Number(v)) < 1e15 ? String(Number(v)) : v) : unesc(v); }
      while (cells.length < idx) cells.push(''); cells[idx] = val; seq = idx + 1;
    }
    if (cells.length > 200) throw new Error('Bảng tính có quá nhiều cột.');
    rows.push(cells);
  }
  return rows.filter(r => r.some(c => c.trim() !== ''));
}
/** Đọc sheet đầu tiên của file .xlsx. */
export async function readXlsx(buffer: ArrayBuffer | Uint8Array): Promise<string[][]> {
  const z = listZip(buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)), get = async (n: string) => { const f = z.get(n); return f ? stripNs(dec.decode(await f())) : null; };
  if (!z.has('xl/workbook.xml')) throw new Error('Không phải file Excel .xlsx hợp lệ.');
  const wb = (await get('xl/workbook.xml'))!, rels = (await get('xl/_rels/workbook.xml.rels')) ?? '';
  const first = /<sheet\b[^>]*>/.exec(wb)?.[0], rid = first && (/r:id="([^"]*)"/.exec(first)?.[1]);
  let target = rid && [...rels.matchAll(/<Relationship\b[^>]*>/g)].map(m => m[0]).find(t => attr(t, 'Id') === rid);
  let path = target ? attr(target, 'Target') ?? '' : 'worksheets/sheet1.xml'; path = path.startsWith('/') ? path.slice(1) : `xl/${path.replace(/^\.\//, '')}`;
  const sheet = await get(path); if (sheet === null) throw new Error('Không tìm thấy bảng tính trong file Excel.');
  const ssXml = await get('xl/sharedStrings.xml'); target = undefined;
  return sheetRows(sheet, ssXml ? sharedStrings(ssXml) : []);
}
