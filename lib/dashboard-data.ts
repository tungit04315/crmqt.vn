// Mục menu thanh bên. (Số liệu mẫu của trang Tổng quan đã được thay bằng dữ liệu thật: lib/server/dashboard.ts.)
export const menu = [
  ['Tổng quan','LayoutDashboard','/dashboard'],['Khách hàng','Users','/customers'],['Cơ hội bán hàng','Filter','/opportunities/pipeline'],
  ['KPI','Gauge','/kpi'],['Công việc','ClipboardList','/tasks'],['Doanh số','BarChart3','/sales'],['Hợp đồng','FileText','/contracts'],
  ['Báo giá & Đơn hàng','Receipt','/quotations'],['Dự án triển khai','FolderKanban','/projects'],['Chăm sóc khách hàng','Headphones','/care'],
  ['Sản phẩm & Dịch vụ','Package','/products'],['Tài liệu đào tạo','GraduationCap','/training'],['Tiện ích','LayoutGrid','/utilities'],['Thu chi & Công nợ','Wallet','/finance'],['Nhân sự & Phòng ban','Building2','/hr'],['Chấm công','Clock','/attendance'],['Bảng lương','Banknote','/payroll'],
  ['Báo cáo & Phân tích','PieChart','/reports'],['Thông báo & Lịch','CalendarDays','/notifications'],['Cài đặt','Settings','/settings'],
] as const;
