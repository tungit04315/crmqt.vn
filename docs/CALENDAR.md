# Thông báo & Lịch (`/notifications`)

## Lịch
Calendar View 4 kiểu: **Tháng / Tuần / Ngày / Danh sách**. Tuần bắt đầu Thứ 2, ngày giờ theo giờ Việt Nam (UTC+7). Lưu kiểu xem + bộ lọc trong trình duyệt.
Nguồn (mỗi nguồn bật/tắt được, màu riêng; **quá hạn = đỏ, đã xong = xám gạch ngang**):
| Nguồn | Mốc | Điều kiện |
|---|---|---|
| Lịch cá nhân & cuộc họp | giờ bắt đầu–kết thúc / cả ngày, nhiều ngày | do bạn tạo hoặc bạn được mời |
| Công việc | Hạn hoàn thành | bỏ việc đã hủy; việc đã xong hiện xám |
| Hợp đồng | Ngày hết hạn | bỏ nháp / đã hủy / đã kết thúc |
| Thu tiền | Hạn thanh toán của đợt | chỉ khoản còn dư nợ |
| Báo giá | Hết hiệu lực | chỉ báo giá đã gửi |
| Cơ hội | Ngày dự kiến chốt | chỉ cơ hội đang mở |
| CSKH | Hạn xử lý | chỉ yêu cầu chưa giải quyết |

**Phạm vi dữ liệu**: các mốc phái sinh dùng lại đúng bộ tải của báo cáo (đã phân quyền công ty / phòng ban / của mình). Mặc định bật "Chỉ của tôi"; tắt để xem mốc của nhân viên trong phạm vi được xem. Lịch cá nhân chỉ chủ và người được mời thấy; **chỉ chủ được sửa/xóa**.
Thao tác: bấm ô ngày để xem chi tiết, **nhấp đúp hoặc nút +** để tạo lịch, bấm ô giờ trong Tuần/Ngày để tạo lịch đúng giờ đó, bấm mốc để xem chi tiết và mở bản ghi gốc.

## Thông báo
Chuông trên thanh đầu trang + tab "Thông báo". Mỗi thông báo thuộc một người nhận, có Đã đọc / Ẩn.
Luật (chỉ tính **mục do chính bạn phụ trách**): việc quá hạn / còn ≤24 giờ · hợp đồng còn ≤30 ngày (≤7 ngày là khẩn) · khoản thu quá hạn / ≤7 ngày · báo giá hết hiệu lực ≤3 ngày · cơ hội quá ngày dự kiến / ≤7 ngày · yêu cầu CSKH quá hạn / ≤4 giờ · lịch sắp bắt đầu (≤60 phút), lời mời mới, lịch cả ngày hôm nay.
Không có tiến trình nền nên thông báo **đồng bộ khi bạn mở ứng dụng** (tối đa 1 lần / 5 phút / người; nút "Làm mới" ép tối thiểu 30 giây). Mã thông báo tất định ⇒ không trùng, giữ trạng thái đã đọc; điều kiện hết đúng (xong việc, đã thu tiền, đổi hạn…) ⇒ tự biến mất; quay lại ⇒ báo lại.
Chưa có: thông báo đẩy/email tự động khi không mở ứng dụng, thông báo "được giao việc" theo sự kiện (cần móc vào luồng giao việc), kéo-thả để đổi giờ lịch.

## Kỹ thuật
`lib/calendar-core.ts` (luật thuần + kiểm thử) · `lib/server/calendar.ts` · `lib/server/notifications.ts` · API `/api/calendar[/id|/people]`, `/api/notifications` · collection `calendarEvents`, `notifications`, `notificationState` (chỉ máy chủ — rules mặc định từ chối trình duyệt) · index `calendarEvents(organizationId, attendeeUids)` ở `firestore.indexes.json` (`firebase deploy --only firestore:indexes`).
