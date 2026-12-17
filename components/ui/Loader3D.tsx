/** `overlay`: nền mờ trong suốt để vẫn thấy nội dung phía sau (dùng khi đăng nhập). Hiệu ứng tải 3D ở giữa trang (khối lập phương xoay, thuần CSS, dùng được cả ở máy chủ). `fixed` phủ toàn màn hình; mặc định chiếm vùng nội dung. */
export default function Loader3D({ label = 'Đang tải', fixed = true, overlay = false }: { label?: string; fixed?: boolean; overlay?: boolean }) {
  return (<div role="status" aria-live="polite" className={`${fixed ? 'fixed inset-0 z-50' : 'min-h-[60vh]'} grid place-items-center ${overlay ? 'bg-white/55 backdrop-blur-[3px]' : 'bg-[#f1f5fb]'}`}>
    <div className="flex flex-col items-center"><div className="ld3-stage" aria-hidden="true"><div className="ld3-cube">{[0, 1, 2, 3, 4, 5].map(i => <div key={i} className="ld3-face" />)}</div></div>
      <div className="ld3-shadow" aria-hidden="true" /><p className="mt-4 text-sm font-medium text-slate-500">{label}<span className="ld3-dots inline-block w-4 text-left" aria-hidden="true" /></p></div></div>);
}
