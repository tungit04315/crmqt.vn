import { HttpError } from '@/lib/server/errors';
import { readJson } from '@/lib/server/http';
import { handleWebhook, verifyWebhook } from '@/lib/server/zalo';

// Công khai nhưng chỉ nhận yêu cầu có header X-Bot-Api-Secret-Token đúng (do Zalo gửi lại khóa đã đăng ký ở setWebhook).
export async function POST(req: Request) {
  try { verifyWebhook(req); return Response.json(await handleWebhook(await readJson(req))); }
  catch (e) {
    if (e instanceof HttpError) return Response.json({ error: { code: e.code, message: e.message } }, { status: e.status });
    console.error('[zalo]', e); return Response.json({ ok: true }); // luôn 200 để Zalo không gửi lại liên tục
  }
}
