# Báo cáo & Phân tích — Phase 1 (Reporting Core)

## Phạm vi đã làm
Trung tâm báo cáo `/reports` và 8 báo cáo trên **dữ liệu đã có**: khách hàng, Lead, cơ hội & Pipeline, báo giá, hợp đồng, **doanh số (ký mới)**, công việc, chăm sóc khách hàng.
Mỗi báo cáo: bộ lọc kỳ (hôm nay … năm trước, tùy chọn) + nhân viên + phòng ban; thẻ chỉ số có so sánh kỳ trước; biểu đồ; bảng dữ liệu nguồn (tìm, sắp xếp, phân trang, mở hồ sơ gốc); **click thẻ/biểu đồ để lọc bảng (drill-through)**; xuất Excel / CSV / PDF.

## Chưa làm (chưa có dữ liệu nguồn — hiển thị rõ trong Trung tâm, KHÔNG dựng số giả)
Đơn hàng · Thanh toán/Công nợ/Tuổi nợ · Hoa hồng · Dự án · KPI. Cần phát triển module nguồn trước (đề xuất thứ tự: ghi nhận thu tiền theo đợt hợp đồng → công nợ → KPI).
Chưa có: báo cáo tùy chỉnh, lịch gửi tự động, yêu thích, thẻ tổng quan ở Trung tâm (Phase sau).

## Định nghĩa chỉ số chính (mỗi thẻ có biểu tượng ⓘ hiển thị định nghĩa)
| Chỉ số | Quy tắc |
|---|---|
| **Doanh số ký mới** | Σ giá trị hợp đồng ở trạng thái Đang hiệu lực/Đã kết thúc có **Ngày ký** trong kỳ. Loại: dự thảo, chờ duyệt, chờ ký, đã hủy |
| Giá trị cơ hội đang mở | Giá trị **tiềm năng**, không phải doanh số |
| Dự báo theo xác suất | Σ giá trị × xác suất % của cơ hội đang mở |
| Tỷ lệ thắng | Thắng ÷ (Thắng + Thất bại) có Ngày đóng trong kỳ |
| Tỷ lệ chấp nhận báo giá | Chấp nhận ÷ (Chấp nhận + Từ chối + Hết hạn) |
| Tỷ lệ chuyển đổi Lead | Đã chuyển đổi ÷ Lead tiếp nhận trong kỳ |
| Tỷ lệ công việc đúng hạn | Hoàn thành trước/đúng hạn chót ÷ việc hoàn thành trong kỳ có hạn chót |
Doanh số ký mới ≠ giá trị cơ hội ≠ doanh thu ghi nhận ≠ tiền đã thu ≠ công nợ. Ngày theo giờ Việt Nam (UTC+7).

## Phân quyền (kiểm tra ở máy chủ; ẩn menu chỉ để tiện dùng)
- Dữ liệu báo cáo lấy qua **chính các hàm list của từng phân hệ** (cơ hội, báo giá, hợp đồng, công việc, CSKH) nên thừa hưởng đúng phạm vi: Nhân viên = của mình, Trưởng phòng = phòng mình, Giám đốc/Super Admin = toàn công ty.
- Khách hàng/Lead (ghi trực tiếp từ trình duyệt, chưa có phòng ban): phạm vi suy ra từ phòng ban hiện tại của người phụ trách. **[GIẢ ĐỊNH]** mọi vai trò xem được báo cáo khách hàng (khớp rules hiện tại); Lead chỉ nhóm kinh doanh.
- Bộ lọc nhân viên/phòng ban chỉ thu hẹp thêm, không mở rộng quyền.
- **Xuất báo cáo:** Super Admin, Giám đốc, Trưởng phòng, Kế toán (`EXPORT_ROLES` trong `lib/reports/registry.ts`). Nhân viên KD chỉ xem.
- Danh sách báo cáo theo vai trò: `lib/reports/registry.ts`.

## Nhật ký & bảo mật xuất
- Mỗi lần xuất ghi `reportAuditLogs` (người, vai trò, báo cáo, định dạng, bộ lọc, số dòng, thời gian) **trước khi trả file**; ghi lỗi → không xuất.
- Chống CSV/Excel formula injection (ô bắt đầu `= + - @` được thêm dấu `'`). CSV có BOM UTF-8 mở đúng tiếng Việt trong Excel. Excel ghi cột tiền/số dạng số.
- PDF in tối đa 500 dòng đầu (kèm cảnh báo); dùng Excel/CSV để lấy đủ. PDF chưa gồm biểu đồ.
- Collection `reportAuditLogs`: rules `if false` (chỉ máy chủ).

## Giới hạn kỹ thuật đã biết
- Các phân hệ nguồn giới hạn 1.000 bản ghi (cơ hội, báo giá, hợp đồng; tasks/care phân trang tối đa 1.000 mới nhất), khách hàng/Lead 3.000. Khi chạm trần, báo cáo hiện cảnh báo “số liệu có thể chưa đầy đủ”. Khi dữ liệu lớn hơn cần bảng tổng hợp (Phase sau).
- Tổng hợp tính trên bộ nhớ máy chủ mỗi lần xem (chưa cache).

## Triển khai
1. Giải nén đè mã nguồn, `npm test`, `npm run build`.
2. Deploy Firestore rules + **index mới** `reportAuditLogs (organizationId, uid, at desc)` (`firestore.indexes.json`) — cần cho “Lịch sử xuất gần đây”; chưa deploy index thì mục này chỉ để trống, các phần khác vẫn chạy.
3. Không có biến môi trường mới.
