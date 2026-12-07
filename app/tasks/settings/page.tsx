import { redirect } from 'next/navigation';

// Cấu hình công việc đã chuyển vào Cài đặt; giữ đường dẫn cũ để liên kết đã lưu vẫn dùng được.
export default function Page() { redirect('/settings/tasks'); }
