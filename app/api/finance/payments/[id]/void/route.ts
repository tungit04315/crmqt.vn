import { readJson, route } from '@/lib/server/http';
import { voidPayment } from '@/lib/server/receivables';

export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) => route(req, async c => voidPayment(c, (await params).id, await readJson(req)));
