// Danh mục báo cáo Phase 1. Thêm báo cáo mới = thêm một dòng ở đây + một hàm build trong build.ts + một nhánh loader ở lib/server/reports.ts.
// `roles` chỉ dùng để ẩn/hiện trong giao diện; máy chủ luôn kiểm tra lại bằng phạm vi dữ liệu của từng phân hệ nguồn.
export type ReportKey = 'customers' | 'leads' | 'opportunities' | 'quotations' | 'contracts' | 'sales' | 'receivables' | 'tasks' | 'care';
export interface ReportDef { key: ReportKey; group: string; menu: string; title: string; description: string; roles: string[]; source: string }
const ALL = ['super_admin', 'director', 'manager', 'sales', 'operations', 'accountant', 'customer_service'];
const SALES = ['super_admin', 'director', 'manager', 'sales'];
export const REPORT_GROUPS = ['Khách hàng & bán hàng', 'Kinh doanh & tài chính', 'Hợp đồng & vận hành'] as const;
export const REPORTS: ReportDef[] = [
  { key: 'customers', group: REPORT_GROUPS[0], menu: '11.2.1', title: 'Báo cáo khách hàng', description: 'Quy mô, cơ cấu theo nguồn/ngành/nhóm và khách hàng mới.', roles: ALL, source: 'customers' },
  { key: 'leads', group: REPORT_GROUPS[0], menu: '11.2.2–11.2.3', title: 'Báo cáo Lead & nguồn khách hàng', description: 'Lead tiếp nhận, chuyển đổi và hiệu quả từng nguồn.', roles: SALES, source: 'leads' },
  { key: 'opportunities', group: REPORT_GROUPS[0], menu: '11.2.4–11.2.6', title: 'Báo cáo cơ hội & Pipeline', description: 'Pipeline, dự báo theo xác suất, thắng/thất bại.', roles: SALES, source: 'opportunities' },
  { key: 'quotations', group: REPORT_GROUPS[0], menu: '11.2.7', title: 'Báo cáo báo giá', description: 'Số lượng, giá trị và tỷ lệ chấp nhận báo giá.', roles: SALES, source: 'quotations' },
  { key: 'sales', group: REPORT_GROUPS[1], menu: '11.3.1–11.3.5', title: 'Báo cáo doanh số', description: 'Doanh số ký mới theo Ngày ký, theo nhân viên/loại hợp đồng/khách hàng.', roles: ['super_admin', 'director', 'manager', 'sales', 'accountant'], source: 'contracts' },
  { key: 'receivables', group: REPORT_GROUPS[1], menu: '11.3.6–11.3.8', title: 'Báo cáo thanh toán & công nợ', description: 'Tiền đã thu, công nợ phải thu và tuổi nợ.', roles: ['super_admin', 'director', 'manager', 'sales', 'accountant'], source: 'receivables' },
  { key: 'contracts', group: REPORT_GROUPS[2], menu: '11.4.1–11.4.2', title: 'Báo cáo hợp đồng', description: 'Tình trạng, giá trị và hạn hợp đồng.', roles: ['super_admin', 'director', 'manager', 'sales', 'accountant', 'operations'], source: 'contracts' },
  { key: 'tasks', group: REPORT_GROUPS[2], menu: '11.4.3–11.4.4', title: 'Báo cáo công việc', description: 'Khối lượng, quá hạn và tỷ lệ hoàn thành đúng hạn.', roles: ALL, source: 'tasks' },
  { key: 'care', group: REPORT_GROUPS[2], menu: '11.4.7', title: 'Báo cáo chăm sóc khách hàng', description: 'Yêu cầu hỗ trợ, thời gian phản hồi/xử lý, tỷ lệ giải quyết.', roles: ['super_admin', 'director', 'manager', 'customer_service'], source: 'supportTickets' },
];
/** Chưa có dữ liệu nguồn ở Phase 1 — hiển thị trong Trung tâm báo cáo để người dùng biết, KHÔNG tạo số liệu giả. */
export const PENDING_REPORTS: { menu: string; title: string; reason: string }[] = [
  { menu: '11.2.8', title: 'Báo cáo đơn hàng', reason: 'Chưa có module Đơn hàng.' },
  { menu: '11.3.9', title: 'Báo cáo hoa hồng', reason: 'Chưa có chính sách/dữ liệu hoa hồng.' },
  { menu: '11.4.5–11.4.6', title: 'Tiến độ dự án & hiệu suất thực hiện', reason: 'Chưa có module Dự án.' },
  { menu: '11.5', title: 'KPI & hiệu suất nhân viên', reason: 'Chưa có module KPI.' },
];
export const EXPORT_ROLES = ['super_admin', 'director', 'manager', 'accountant'];
export const reportsForRole = (role: string) => REPORTS.filter(r => r.roles.includes(role));
export const findReport = (k: string) => REPORTS.find(r => r.key === k);
/** Thẻ hiển thị ở màn Tổng quan (xem sơ bộ) của từng báo cáo — thứ tự = thứ tự hiển thị. */
export const HEADLINE: Record<ReportKey, string[]> = {
  customers: ['total', 'new', 'active'], leads: ['received', 'converted', 'rate'], opportunities: ['open', 'openValue', 'rate'], quotations: ['total', 'value', 'rate'],
  sales: ['signed', 'count', 'growth'], receivables: ['collected', 'outstanding', 'overdue'], contracts: ['total', 'active', 'expiring'], tasks: ['total', 'overdue', 'ontime'], care: ['total', 'late', 'rate'],
};
