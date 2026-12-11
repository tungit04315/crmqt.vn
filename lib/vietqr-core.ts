// QR thanh toán chuẩn VietQR (NAPAS 247, chuyển nhanh tới số tài khoản). Logic thuần, không Firebase.
// Không điền nội dung chuyển khoản (để khách tự nhập); số tiền được điền sẵn.
export interface Bank { bin: string; name: string; aliases: string[] }
export const BANKS: Bank[] = [
  { bin: '970436', name: 'Vietcombank', aliases: ['vcb', 'ngoai thuong'] }, { bin: '970415', name: 'VietinBank', aliases: ['vietin', 'ctg', 'cong thuong'] },
  { bin: '970418', name: 'BIDV', aliases: ['dau tu phat trien'] }, { bin: '970405', name: 'Agribank', aliases: ['nong nghiep'] },
  { bin: '970422', name: 'MB Bank', aliases: ['mbbank', 'quan doi', 'mb'] }, { bin: '970407', name: 'Techcombank', aliases: ['tcb', 'ky thuong'] },
  { bin: '970416', name: 'ACB', aliases: ['a chau'] }, { bin: '970432', name: 'VPBank', aliases: ['thinh vuong'] },
  { bin: '970423', name: 'TPBank', aliases: ['tien phong'] }, { bin: '970403', name: 'Sacombank', aliases: ['stb', 'sai gon thuong tin'] },
  { bin: '970437', name: 'HDBank', aliases: ['phat trien tphcm'] }, { bin: '970441', name: 'VIB', aliases: ['quoc te'] },
  { bin: '970443', name: 'SHB', aliases: ['sai gon ha noi'] }, { bin: '970448', name: 'OCB', aliases: ['phuong dong'] },
  { bin: '970426', name: 'MSB', aliases: ['hang hai', 'maritime'] }, { bin: '970440', name: 'SeABank', aliases: ['dong nam a'] },
  { bin: '970449', name: 'LPBank', aliases: ['lienvietpostbank', 'lien viet', 'lpb'] }, { bin: '970431', name: 'Eximbank', aliases: ['xuat nhap khau', 'exim'] },
  { bin: '970429', name: 'SCB', aliases: [] }, { bin: '970428', name: 'Nam A Bank', aliases: ['nam a', 'namabank'] },
  { bin: '970409', name: 'Bac A Bank', aliases: ['bac a', 'bacabank'] }, { bin: '970412', name: 'PVcomBank', aliases: ['dai chung'] },
  { bin: '970425', name: 'ABBank', aliases: ['an binh'] }, { bin: '970433', name: 'VietBank', aliases: ['viet nam thuong tin'] },
  { bin: '970452', name: 'KienlongBank', aliases: ['kien long'] }, { bin: '970419', name: 'NCB', aliases: ['quoc dan'] },
  { bin: '970438', name: 'BaoVietBank', aliases: ['bao viet'] },
];
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const compact = (s: string) => fold(s).replace(/ /g, '');
/** Nhận diện ngân hàng từ tên người dùng gõ ("TP Bank", "Techcombank - CN HCM", "Ngân hàng Vietcombank"...). Không chắc chắn thì trả về null. */
export function resolveBank(name: string): Bank | null {
  const raw = compact(name); if (!raw) return null;
  const hits = BANKS.filter(b => { const key = compact(b.name); return raw.includes(key) || b.aliases.some(a => a.length > 2 && fold(name).includes(a)) || (b.aliases.includes('mb') && /(^| )mb( |$)/.test(fold(name))); });
  return hits.length === 1 ? hits[0] : hits.length > 1 ? hits.sort((a, b) => compact(b.name).length - compact(a.name).length)[0] : null;
}

const tlv = (id: string, v: string) => `${id}${String(v.length).padStart(2, '0')}${v}`;
export function crc16(s: string): string { let c = 0xffff; for (const ch of Buffer.from(s, 'utf8')) { c ^= ch << 8; for (let i = 0; i < 8; i++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff; } return c.toString(16).toUpperCase().padStart(4, '0'); }
export const cleanAccount = (s: string) => s.replace(/[\s.\-]/g, '');
/** Chuỗi EMVCo/VietQR. amount: số nguyên VND (>0 → QR động có sẵn số tiền, ngược lại QR tĩnh). */
export function vietQrPayload(p: { bin: string; account: string; amount?: number }): string {
  if (!/^\d{6}$/.test(p.bin)) throw new Error('Mã ngân hàng không hợp lệ.');
  if (!/^[0-9A-Za-z]{1,19}$/.test(p.account)) throw new Error('Số tài khoản không hợp lệ.');
  const amount = Number.isInteger(p.amount) && (p.amount as number) > 0 ? String(p.amount) : '';
  const body = tlv('00', '01') + tlv('01', amount ? '12' : '11') + tlv('38', tlv('00', 'A000000727') + tlv('01', tlv('00', p.bin) + tlv('01', p.account)) + tlv('02', 'QRIBFTTA'))
    + tlv('53', '704') + (amount ? tlv('54', amount) : '') + tlv('58', 'VN') + '6304';
  return body + crc16(body);
}

