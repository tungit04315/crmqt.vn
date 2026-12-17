import { readJson, route } from '@/lib/server/http';
import { addLeadCare } from '@/lib/server/leads';

export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) => route(req, async c => addLeadCare(c, (await params).id, await readJson(req)));
