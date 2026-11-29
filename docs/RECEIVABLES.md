# Thu tiền & Công nợ (menu "Thu chi & Công nợ" → /finance)

## Quy trình
1. Hợp đồng đã ký (Đang hiệu lực / Đã kết thúc) xuất hiện ở thẻ **Chờ lập kế hoạch thu**.
2. Kế toán / Giám đốc / Super Admin bấm **Lập kế hoạch thu**: hệ thống gợi ý các đợt từ lịch thanh toán trong hợp đồng (Web/SEO/Tích xanh); hợp đồng nhập tay → 1 đợt 100%. Kế toán nhập **ngày đến hạn** cho từng đợt. Tổng các đợt phải bằng đúng giá trị hợp đồng. Mỗi hợp đồng chỉ có một kế hoạch.
3. Ghi nhận **từng lần thu** (số tiền ≤ còn lại, ngày không ở tương lai, phương thức, mã chứng từ). Gửi lại cùng `requestId` không tạo khoản trùng.
4. Thu nhầm → **Hủy khoản thu** (bắt buộc lý do). Bản ghi không bị xóa; số đã thu được trừ lại; có lịch sử.

## Quyền
| Vai trò | Xem | Ghi (lập kế hoạch, thu, hủy, đổi hạn) |
|---|---|---|
| Super Admin, Giám đốc, Kế toán | Toàn công ty | Có |
| Trưởng phòng | Phòng mình | Không |
| Nhân viên KD | Hợp đồng mình phụ trách | Không |
| Vai trò khác | Không | Không |

Quyền được kiểm tra ở máy chủ (`lib/server/receivables.ts`); giao diện chỉ ẩn/hiện.

## Dữ liệu (Firestore, rules `if false` — chỉ ghi qua API)
- `receivables/{id}` (+ `history`): từng khoản phải thu.
- `receivablePlans/{org}_{contractId}`: khóa mỗi hợp đồng một kế hoạch.
- `receivablePayments/{uid10_requestId}`: từng lần thu.

Không cần thêm index. Cần **deploy `firestore.rules`**.

## Quy ước tính
- Quá hạn: còn nợ và Hạn thu < hôm nay (giờ VN). Tuổi nợ: Chưa đến hạn, 1–30, 31–60, 61–90, >90 ngày.
- Báo cáo mới: **Báo cáo thanh toán & công nợ** (`/reports/receivables`). Hợp đồng chưa lập kế hoạch chưa nằm trong công nợ.

## Giới hạn hiện tại
Tối đa 2.000 khoản/tải (có cảnh báo cắt bớt). Chưa có: nhắc nợ tự động, xuất hóa đơn, đối soát ngân hàng, hoàn tiền.

## Nhắc nợ & cảnh báo (fix13)
- Đầu trang /finance có khung **Cần chú ý**: khoản quá hạn và khoản đến hạn trong 7 ngày.
- Trong chi tiết khoản thu, người có quyền ghi bấm **Nhắc nợ qua email**: xem trước nội dung (kèm thông tin chuyển khoản từ hồ sơ công ty), sửa email người nhận (mặc định email khách hàng), gửi.
- Dùng cùng cấu hình EmailJS như email ký hợp đồng. Mỗi khoản chỉ nhắc 1 lần/24 giờ; có lịch sử và bộ đếm số lần nhắc. Gửi lỗi thì không tính là đã nhắc.
- Chưa tự động gửi theo lịch (cần cron riêng) — hiện do Kế toán chủ động bấm gửi.
