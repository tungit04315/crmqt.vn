import { redirect } from 'next/navigation';

// Danh sách cơ hội đã gộp vào Sales Pipeline (chế độ Danh sách + bộ lọc trạng thái / nhân viên / thời gian)
export default function Page() { redirect('/opportunities/pipeline'); }
