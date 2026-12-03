'use client';
// Next 16 (cacheComponents) giữ lại trang đã mở ở trạng thái ẩn thay vì huỷ nó. Với trang TẠO MỚI, quay lại sẽ thấy dữ liệu cũ, nút "đang xử lý" vẫn quay
// và — nguy hiểm hơn — mã chống trùng (requestId) cũ, khiến lần tạo thứ hai bị coi là gửi lại lần đầu. Bọc form tạo mới bằng thành phần này: mỗi khi trang
// bị ẩn đi (rời trang), form được dựng lại từ đầu (dữ liệu trống, requestId mới).
import { Fragment, useEffect, useState, type ReactNode } from 'react';

export default function FreshOnVisit({ children }: { children: ReactNode }) {
  const [gen, setGen] = useState(0);
  useEffect(() => () => setGen(g => g + 1), []); // cleanup chạy khi trang bị ẩn/huỷ → lần hiện tiếp theo là một form mới
  return <Fragment key={gen}>{children}</Fragment>;
}
