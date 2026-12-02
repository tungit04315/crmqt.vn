# Quản lý tài khoản & phòng ban

Trang: `/settings/users` (Tài khoản & Phân quyền), `/settings/departments` (Phòng ban). Chỉ **Quản trị viên** và **Giám đốc** thao tác; vai trò khác gọi API sẽ nhận 403.

- Thêm tài khoản: tạo người dùng Firebase Auth (không mật khẩu) + hồ sơ `users/{uid}` (status `active`), gửi email "đặt mật khẩu" nếu đã cấu hình EmailJS, đồng thời hiện liên kết để chép gửi tay. Ghi hồ sơ lỗi → tự xóa tài khoản Auth vừa tạo.
- Sửa: họ tên, điện thoại, chức danh, vai trò, phòng ban. Đổi vai trò/phòng ban hoặc khóa → thu hồi phiên đăng nhập cũ ngay.
- Khóa/mở khóa: đồng bộ cờ `disabled` bên Firebase Auth. Tài khoản KHÔNG xóa (giữ lịch sử dữ liệu).
- Quy tắc: Giám đốc không tạo/sửa/gán Quản trị viên; không ai tự đổi vai trò hoặc tự khóa mình; Trưởng phòng và Nhân viên KD bắt buộc có phòng ban; mọi thay đổi ghi vào collection `userAudit`.
- Phòng ban: thêm, đổi tên (không trùng), xóa (chặn nếu còn nhân viên).
- Vai trò vẫn cố định 7 loại; quyền của từng vai trò nằm trong mã (`lib/user-core.ts` mô tả phạm vi). Chưa có ma trận quyền tùy chỉnh.
- Cần quyền Firebase Admin (service account sẵn có đã dùng cho API) — tạo/khóa người dùng Auth. Collection `userAudit` chỉ máy chủ ghi, không cần sửa rules.
