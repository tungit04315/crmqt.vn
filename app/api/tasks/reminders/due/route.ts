import { reminderOrg, secretRoute } from '@/lib/server/reminder-auth';
import { dueReminders } from '@/lib/server/tasks';
import { sendZaloReminders } from '@/lib/server/zalo';

// Apps Script gọi định kỳ để lấy danh sách việc cần nhắc (chỉ đọc). Xác thực bằng khóa bí mật, không dùng đăng nhập người dùng.
export const GET = (req: Request) => secretRoute(req, async () => {
  const org = reminderOrg(req.url);
  await sendZaloReminders(org).catch(e => console.error('[zalo] reminders', e)); // nhắc qua Zalo chạy cùng nhịp với Apps Script; lỗi Zalo không chặn nhắc mail
  return dueReminders(org);
});
