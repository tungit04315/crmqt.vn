import { reminderOrg, secretRoute } from '@/lib/server/reminder-auth';
import { sendZaloReminders } from '@/lib/server/zalo';

// Apps Script gọi cùng nhịp với nhắc mail: máy chủ tự gửi nhắc Zalo cho các việc chọn “Nhắc qua Zalo”. Xác thực bằng khóa bí mật.
export const GET = (req: Request) => secretRoute(req, async () => sendZaloReminders(reminderOrg(req.url)));
