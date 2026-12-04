# Quản lý tài khoản & phòng ban

Trang: `/settings/users` (Tài khoản & Phân quyền), `/settings/departments` (Phòng ban). Chỉ **Quản trị viên** và **Giám đốc** thao tác; vai trò khác gọi API sẽ nhận 403.

- Thêm tài khoản: tạo người dùng Firebase Auth (không mật khẩu) + hồ sơ `users/{uid}` (status `active`), gửi email "đặt mật khẩu" nếu đã cấu hình EmailJS, đồng thời hiện liên kết để chép gửi tay. Ghi hồ sơ lỗi → tự xóa tài khoản Auth vừa tạo.
- Sửa: họ tên, điện thoại, chức danh, vai trò, phòng ban. Đổi vai trò/phòng ban hoặc khóa → thu hồi phiên đăng nhập cũ ngay.
- Khóa/mở khóa: đồng bộ cờ `disabled` bên Firebase Auth. Tài khoản KHÔNG xóa (giữ lịch sử dữ liệu).
- Quy tắc: Giám đốc không tạo/sửa/gán Quản trị viên; không ai tự đổi vai trò hoặc tự khóa mình; Trưởng phòng và Nhân viên KD bắt buộc có phòng ban; mọi thay đổi ghi vào collection `userAudit`.
- Phòng ban: thêm, đổi tên (không trùng), xóa (chặn nếu còn nhân viên).
- Vai trò vẫn cố định 7 loại; quyền của từng vai trò nằm trong mã (`lib/user-core.ts` mô tả phạm vi). Chưa có ma trận quyền tùy chỉnh.
- Cần quyền Firebase Admin (service account sẵn có đã dùng cho API) — tạo/khóa người dùng Auth. Collection `userAudit` chỉ máy chủ ghi, không cần sửa rules.

## Phạm vi xem Khách hàng

Khách hàng đọc trực tiếp từ Firestore nên phạm vi được áp dụng cả ở quy tắc bảo mật (`firestore.rules`, hàm `custScope`) lẫn truy vấn (`lib/customer-scope.ts`, `lib/customers.ts`):
- Quản trị, Giám đốc, Kế toán, Vận hành, CSKH: toàn công ty. Trưởng phòng: khách mình phụ trách + khách của phòng mình (`departmentId` ghi trên khách). Nhân viên KD: chỉ khách mình phụ trách.
- Kiểm tra trùng MST/SĐT/email chạy ở máy chủ (`/api/customers/duplicate`) trên toàn công ty, chỉ trả mã + tên.
- Khách hàng cũ chưa có `departmentId`: chạy `node scripts/backfill-customer-department.mjs` (xem trước) rồi `--apply` để Trưởng phòng thấy khách của phòng mình.
- Sau khi cập nhật code phải **deploy lại `firestore.rules`**.

## Rà soát phạm vi dữ liệu toàn hệ thống (fix29)
- **Lead**: Quản trị/Giám đốc xem tất cả; Trưởng phòng xem Lead của mình + của phòng (Lead lưu `departmentId`); Nhân viên KD chỉ Lead của mình; Kế toán/Vận hành/CSKH không xem Lead. Kiểm tra trùng Lead chạy ở máy chủ (`/api/leads/duplicate`).
- **Người liên hệ**: xem/thêm/sửa theo phạm vi của khách hàng chứa nó (rules dùng `custOf(customerId)`).
- **Hoạt động**: xem nếu là người tạo, vai trò toàn công ty, hoặc xem được khách hàng gắn kèm. Trang "Tất cả hoạt động" của NV KD/Trưởng phòng chỉ liệt kê hoạt động do mình tạo; xem theo từng khách hàng vẫn đầy đủ trong phạm vi.
- **Máy chủ**: tạo/đổi khách hàng của Cơ hội, Báo giá, Hợp đồng, Công việc, Chăm sóc đều kiểm tra quyền với khách đó (`assertCustomerAccess`, 403 nếu khách ngoài phạm vi).
- Triển khai: `firebase deploy --only firestore:rules`, rồi `node scripts/backfill-customer-department.mjs --apply` (bổ sung phòng ban cho cả khách hàng và Lead cũ).
