import { readJson, route } from '@/lib/server/http';
import { reminderPreview, sendReminder } from '@/lib/server/receivables';

export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) => route(req, async c => reminderPreview(c, (await params).id));
export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) => route(req, async c => sendReminder(c, (await params).id, await readJson(req)));
