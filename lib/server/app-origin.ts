/** Địa chỉ gốc của ứng dụng để dựng liên kết gửi cho người dùng: ưu tiên biến môi trường APP_URL, sau đó tới host thực của yêu cầu. */
export function appOrigin(req: Request): string | null {
  const env = process.env.APP_URL?.trim().replace(/\/+$/, '');
  if (env && /^https?:\/\/[^\s/]+$/i.test(env)) return env;
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host'), proto = req.headers.get('x-forwarded-proto')?.split(',')[0] ?? (host?.startsWith('localhost') ? 'http' : 'https');
  return host && /^[A-Za-z0-9.-]+(:\d+)?$/.test(host) ? `${proto}://${host}` : null;
}
