import { readJson, route } from '@/lib/server/http';
import { assignLead } from '@/lib/server/leads';

export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) => route(req, async c => assignLead(c, (await params).id, await readJson(req)));
