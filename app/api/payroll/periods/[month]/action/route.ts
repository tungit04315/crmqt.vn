import { readJson, route } from '@/lib/server/http';
import { transition } from '@/lib/server/payroll';

export const POST = (req: Request, { params }: { params: Promise<{ month: string }> }) => route(req, async c => transition(c, (await params).month, ((await readJson(req)) as { action?: unknown }).action));
