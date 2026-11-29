import { readJson, route } from '@/lib/server/http';
import { setDueDate } from '@/lib/server/receivables';

export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) => route(req, async c => setDueDate(c, (await params).id, await readJson(req)));
