import type { Range } from './period';

export type Fmt = 'int' | 'vnd' | 'pct' | 'days' | 'min' | 'text' | 'date';
/** Thẻ chỉ số. `basis`: 'period' = tính theo kỳ đã chọn; 'snapshot' = tình trạng tại thời điểm xem (không phụ thuộc kỳ). `def` = định nghĩa + công thức + nguồn. */
export interface Card { key: string; label: string; value: number | null; format: Fmt; prev?: number | null; growth?: number | null; basis: 'period' | 'snapshot'; def: string; tag?: string }
export interface ChartPoint { name: string; value: number; value2?: number; tag?: string }
export interface Chart { key: string; title: string; kind: 'bar' | 'line' | 'area' | 'donut' | 'hbar'; unit: Fmt; seriesNames?: [string, string?]; data: ChartPoint[]; note?: string }
export interface Column { key: string; label: string; format: Fmt }
export type Cell = string | number | null;
/** Một dòng dữ liệu nguồn. `tags` dùng để click thẻ/biểu đồ → lọc bảng; `href` mở hồ sơ nghiệp vụ gốc. */
export interface TRow { cells: Record<string, Cell>; href: string | null; tags: string[] }
export interface ReportResult {
  key: string; title: string; description: string; range: Range; prev: Range;
  cards: Card[]; charts: Chart[]; columns: Column[]; rows: TRow[];
  /** Nguồn dữ liệu có thể chưa đầy đủ (chạm trần truy vấn) */ partial: boolean;
  /** Ghi chú về chỉ số chưa có dữ liệu nguồn hoặc quy ước đặc biệt */ notes: string[];
  generatedAt: string;
}
export interface Filters { ownerUid?: string; departmentId?: string }
