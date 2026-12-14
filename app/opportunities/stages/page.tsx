import { redirect } from 'next/navigation';

// Cấu hình giai đoạn bán hàng đã chuyển vào Cài đặt; giữ đường dẫn cũ để liên kết/ghi nhớ cũ vẫn dùng được.
export default function Page() { redirect('/settings/sales-stages'); }
