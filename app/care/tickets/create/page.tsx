import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import TicketForm from '@/components/care/TicketForm';
import FreshOnVisit from '@/components/ui/FreshOnVisit';

// Trang chỉ hiển thị sau khi xác thực phía trình duyệt nên không thể "điều hướng tức thì": tắt kiểm tra Instant cho đoạn này (xem app/care/layout.tsx)
export const instant = false;

export default function CreateTicket() {
  return <div className="mx-auto max-w-6xl space-y-5">
    <div><Link href="/care/tickets" className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline"><ArrowLeft size={14} />Danh sách yêu cầu hỗ trợ</Link>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">Tạo yêu cầu hỗ trợ</h1>
      <p className="text-sm text-slate-500">Ghi nhận yêu cầu của khách hàng. Hệ thống tự tính hạn phản hồi và hạn giải quyết theo mức ưu tiên.</p></div>
    <FreshOnVisit><TicketForm /></FreshOnVisit></div>;
}
