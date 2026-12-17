// Dựng tài liệu pdfmake cho hợp đồng tạo từ mẫu tùy chỉnh. Cùng bố cục trang và khối chữ ký với hợp đồng Web/SEO để luồng ký điện tử dùng lại nguyên vẹn.
import { SIG_ID, SIG_LAYOUT } from '../contract-doc/pdf-defs';
import type { DocDef } from '../contract-doc/types';
import { bodyLines, fill, varMap, type CustomDoc, type Line } from './core';

const para = (text: string, o: { bold?: boolean; italic?: boolean; align?: string; top?: number; bottom?: number; size?: number } = {}) =>
  ({ text, bold: o.bold, italics: o.italic, alignment: o.align, fontSize: o.size, margin: [0, o.top ?? 0, 0, o.bottom ?? 6] });
const heading = (text: string, pageBreak = false) => ({ text, bold: true, margin: [0, pageBreak ? 0 : 14, 0, 6], pageBreak: pageBreak ? 'before' : undefined });

function lineNode(l: Line) {
  switch (l.kind) {
    case 'sub': return { text: l.text, bold: true, margin: [0, 4, 0, 4] };
    case 'bullet': return { text: [{ text: '•  ' }, { text: l.text }], margin: [18, 0, 0, 4] };
    case 'num': return { text: [{ text: `${l.label} ` }, { text: l.text }], margin: [10, 0, 0, 5] };
    case 'letter': return { text: [{ text: `${l.label} ` }, { text: l.text }], margin: [18, 0, 0, 5] };
    default: return para(l.text);
  }
}

export function buildCustomDocDefinition(d: CustomDoc): DocDef {
  const t = d.template, m = varMap(d), a = d.partyA, b = d.partyB;
  const content: unknown[] = [
    para('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', { bold: true, align: 'center', bottom: 2 }),
    para('Độc lập - Tự do - Hạnh phúc', { italic: true, align: 'center', bottom: 2 }),
    para('---o0o---', { align: 'center', bottom: 14 }),
    { text: t.docTitle.toUpperCase(), bold: true, fontSize: 13, alignment: 'center', margin: [0, 0, 0, 2] },
    para(`(Số: ${d.contractNumber})`, { italic: true, align: 'center', bottom: 14 }),
  ];
  const pre = t.preamble.split('\n').map(x => x.trim()).filter(Boolean);
  pre.forEach((x, i) => content.push(para(fill(x, m), { italic: true, bottom: i === pre.length - 1 ? 14 : 6 })));
  content.push(para(`${m.ngay_ky}${d.signPlace ? `, tại ${d.signPlace}` : ''}, chúng tôi gồm có:`, { bottom: 14 }));
  content.push(heading(`BÊN A: ${a.companyName.toUpperCase()}`));
  [`Mã số thuế/CCCD: ${a.taxCode}`, `Địa chỉ: ${a.address}`, `Người đại diện: ${m['ben_a.nguoi_dai_dien'].replace(a.representativeName, a.representativeName.toUpperCase())}`, `Chức vụ: ${a.representativePosition}`, `Điện thoại: ${a.phone}`, ...(a.email ? [`Email: ${a.email}`] : [])].forEach(x => content.push(para(x, { bottom: 3 })));
  content.push(heading(`BÊN B: ${b.companyName.toUpperCase()}`));
  [`Mã số thuế/CCCD: ${b.taxCode}`, `Địa chỉ: ${b.address}`, `Người đại diện: ${m['ben_b.nguoi_dai_dien'].replace(b.representativeName, b.representativeName.toUpperCase())}`, `Chức vụ: ${b.representativePosition}`,
    ...(b.hotline ? [`Điện thoại: ${b.hotline}`] : []), ...(b.email ? [`Email: ${b.email}`] : []), ...(b.bankAccount ? [`Số tài khoản: ${b.bankAccount}${b.bankName ? ` – ${b.bankName}` : ''}`] : [])].forEach(x => content.push(para(x, { bottom: 3 })));
  if (t.intro) content.push(para(fill(t.intro, m), { top: 10, bottom: 4 }));
  for (const s of t.sections.filter(x => !x.appendix)) { content.push(heading(fill(s.title, m))); bodyLines(s.body, d).forEach(l => content.push(lineNode(l))); }
  content.push({
    id: SIG_ID, unbreakable: true, margin: [0, 24, 0, 0], layout: 'noBorders',
    table: { widths: ['*', '*'], body: [
      [{ text: 'ĐẠI DIỆN BÊN A', bold: true, alignment: 'center', margin: [0, 0, 0, 40] }, { text: 'ĐẠI DIỆN BÊN B', bold: true, alignment: 'center', margin: [0, 0, 0, 40] }],
      [{ text: a.representativeName.toUpperCase(), bold: true, alignment: 'center', margin: [0, 0, 0, SIG_LAYOUT.evidenceReserve] }, { text: b.representativeName.toUpperCase(), bold: true, alignment: 'center', margin: [0, 0, 0, SIG_LAYOUT.evidenceReserve] }],
    ] },
  });
  for (const s of t.sections.filter(x => x.appendix)) { content.push(heading(fill(s.title, m), true)); bodyLines(s.body, d).forEach(l => content.push(lineNode(l))); }
  return { pageSize: 'A4', pageMargins: [71, 57, 57, 57], defaultStyle: { font: 'Roboto', fontSize: 11, lineHeight: 1.15 }, content } as DocDef;
}
