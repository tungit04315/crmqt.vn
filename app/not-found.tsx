import Link from 'next/link';
import { Construction } from 'lucide-react';

// Gõ trực tiếp địa chỉ chưa có: thông báo thân thiện thay vì trang 404 trơ trọi.
export default function NotFound() {
  return (<main className="grid min-h-screen place-items-center bg-slate-50 p-6">
    <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-lg ring-1 ring-slate-200">
      <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-amber-50 text-amber-500"><Construction size={32} /></span>
      <h1 className="mt-5 text-xl font-semibold text-slate-900">Tính năng đang phát triển</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-500">Trang bạn tìm chưa có hoặc đang được phát triển. Vui lòng quay lại và tiếp tục sử dụng các chức năng khác.</p>
      <Link href="/dashboard" className="mt-6 inline-flex h-10 items-center rounded-lg bg-blue-600 px-5 text-sm font-medium text-white hover:bg-blue-700">Về trang Tổng quan</Link>
    </div></main>);
}
