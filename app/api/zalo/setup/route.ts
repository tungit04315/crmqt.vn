import { HttpError } from '@/lib/server/errors';
import { route } from '@/lib/server/http';
import { setupZaloWebhook } from '@/lib/server/zalo';

// Chỉ Giám đốc trở lên: đăng ký địa chỉ nhận tin nhắn của bot (làm một lần sau khi thêm ZALO_BOT_TOKEN và APP_BASE_URL).
export const POST = (req: Request) => route(req, async c => {
  if (c.role !== 'super_admin' && c.role !== 'director') throw new HttpError(403, 'forbidden', 'Chỉ Giám đốc trở lên được cấu hình Zalo.');
  return setupZaloWebhook();
});
