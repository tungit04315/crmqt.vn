import { Extension } from '@tiptap/core';

export const TABLE_STYLES = [['grid', 'Lưới'], ['header', 'Tiêu đề màu'], ['lines', 'Kẻ ngang'], ['minimal', 'Tối giản'], ['bold', 'Viền đậm'], ['plain', 'Không viền']] as const;
export const TABLE_ACCENTS = [['blue', 'Xanh dương', '#2563eb'], ['green', 'Xanh lá', '#059669'], ['orange', 'Cam', '#ea580c'], ['red', 'Đỏ', '#dc2626'], ['purple', 'Tím', '#7c3aed'], ['slate', 'Xám đen', '#334155']] as const;
export const CELL_COLORS = ['#fee2e2', '#ffedd5', '#fef9c3', '#dcfce7', '#cffafe', '#dbeafe', '#ede9fe', '#fce7f3', '#e2e8f0', '#1e293b'] as const;
const ST = TABLE_STYLES.map(x => x[0]) as string[], AC = TABLE_ACCENTS.map(x => x[0]) as string[];
export interface TableLook { tstyle: string; taccent: string; banded: boolean; firstcol: boolean }

declare module '@tiptap/core' {
  interface Commands<ReturnType> { tableStyle: { setTableLook: (look: Partial<TableLook>) => ReturnType; setCellBg: (color: string | null) => ReturnType } }
}

/** Kiểu bảng như Word: mẫu bảng, màu nhấn, hàng xen kẽ, cột đầu đậm (lưu dạng thuộc tính data-*, CSS trong `.doc-body`) và tô màu nền ô (style nội tuyến). */
export const TableStyle = Extension.create({
  name: 'tableStyle',
  addGlobalAttributes() {
    const flag = (n: string) => ({ default: false, parseHTML: (el: HTMLElement) => el.getAttribute(n) === 'true', renderHTML: (a: Record<string, unknown>) => (a[n.slice(5)] ? { [n]: 'true' } : {}) });
    return [
      { types: ['table'], attributes: {
        tstyle: { default: 'grid', parseHTML: (el: HTMLElement) => { const v = el.getAttribute('data-tstyle') ?? ''; return ST.includes(v) ? v : 'grid'; }, renderHTML: (a: Record<string, unknown>) => ({ 'data-tstyle': ST.includes(String(a.tstyle)) ? String(a.tstyle) : 'grid' }) },
        taccent: { default: 'blue', parseHTML: (el: HTMLElement) => { const v = el.getAttribute('data-taccent') ?? ''; return AC.includes(v) ? v : 'blue'; }, renderHTML: (a: Record<string, unknown>) => ({ 'data-taccent': AC.includes(String(a.taccent)) ? String(a.taccent) : 'blue' }) },
        banded: flag('data-banded'), firstcol: flag('data-firstcol'),
      } },
      { types: ['tableCell', 'tableHeader'], attributes: {
        bg: { default: null, parseHTML: (el: HTMLElement) => el.style.backgroundColor || null, renderHTML: (a: Record<string, unknown>) => (a.bg ? { style: `background-color: ${a.bg}` } : {}) },
      } },
    ];
  },
  addCommands() {
    return {
      setTableLook: look => ({ commands }) => commands.updateAttributes('table', look),
      setCellBg: color => ({ commands }) => commands.setCellAttribute('bg', color),
    };
  },
});
