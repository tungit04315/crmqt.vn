import { qrPng } from '@/lib/qr-encode';
import { vietQrPayload } from '@/lib/vietqr-core';
import { verifyQrToken } from '@/lib/vietqr-token';
import { qrSecret } from '@/lib/server/vietqr';

// Công khai (khách mở trong email) nhưng chỉ phục vụ liên kết có chữ ký do hệ thống tạo.
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params, secret = qrSecret(), p = secret ? verifyQrToken(secret, token.replace(/\.png$/i, '')) : null;
  if (!p) return new Response('Not found', { status: 404 });
  const png = qrPng(vietQrPayload(p));
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } });
}
