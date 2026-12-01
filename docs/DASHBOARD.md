# Trang Tổng quan (Dashboard – Trung tâm điều hành)

Dữ liệu THẬT, lấy qua `GET /api/dashboard?period=…&from=…&to=…&departmentId=…`.

- **Kỳ**: lịch chọn khoảng ngày (`components/ui/DateRangePicker.tsx`) — cột chọn nhanh (Hôm nay … Năm trước) + lịch 2 tháng, bấm 2 lần để chọn Từ–Đến, tối đa 3 năm. Kỳ được giữ trên URL (`?period=custom&from=…&to=…`).
- **Chỉ số**: không tự định nghĩa lại — dùng đúng thẻ/biểu đồ của các báo cáo (`lib/reports/build.ts`) nên số liệu trùng khớp với trang Báo cáo. Ghép/rút gọn ở `lib/dashboard-build.ts`.
- **Phân quyền / phạm vi**: dùng cùng bộ tải dữ liệu của báo cáo; mục nào vai trò không được xem báo cáo tương ứng sẽ hiện "Vai trò của bạn không có quyền xem mục này". Nhân viên KD chỉ thấy phần của mình, Trưởng phòng thấy phòng mình.
- **Bộ lọc**: Phòng ban (thật). Bộ lọc "Chi nhánh" của bản mẫu đã bỏ vì hệ thống chưa có dữ liệu chi nhánh.
- **Doanh số ký mới ≠ tiền đã thu ≠ công nợ**: biểu đồ vẽ hai đường riêng. "Doanh thu ghi nhận" và "mục tiêu doanh số" chưa có dữ liệu nguồn nên không hiển thị (không bịa số).
- Ô "Công nợ", "Giá trị cơ hội đang mở", "Công việc quá hạn" là số **tại thời điểm xem** (không phụ thuộc kỳ).
- Cảnh báo: công nợ quá hạn, công việc quá hạn, yêu cầu chăm sóc quá hạn, hợp đồng sắp hết hạn — bấm để mở trang xử lý.
