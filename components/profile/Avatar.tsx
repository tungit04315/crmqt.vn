/** Ảnh đại diện: dùng ảnh người dùng đã tải lên, nếu chưa có thì hiện chữ cái đầu. */
export const initialsOf = (name: string) => { const p = name.trim().split(/\s+/); return (p.length > 1 ? p[0][0] + p[p.length - 1][0] : p[0].slice(0, 2)).toUpperCase(); };
export default function Avatar({ name, url, className = 'h-9 w-9 text-sm' }: { name: string; url?: string | null; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (url) return <img src={url} alt={name} className={`rounded-full object-cover ${className}`} />;
  return <span aria-label={name} className={`grid place-items-center rounded-full bg-blue-100 font-semibold text-blue-700 ${className}`}>{initialsOf(name)}</span>;
}
