import { readJson, route } from '@/lib/server/http';
import { recordPayment } from '@/lib/server/receivables';

export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) => route(req, async c => recordPayment(c, (await params).id, await readJson(req)));
