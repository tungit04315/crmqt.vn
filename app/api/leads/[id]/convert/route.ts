import { readJson, route } from '@/lib/server/http';
import { convertLead } from '@/lib/server/leads';

export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) => route(req, async c => convertLead(c, (await params).id, await readJson(req)));
