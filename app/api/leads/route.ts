import { readJson, route } from '@/lib/server/http';
import { createLead } from '@/lib/server/leads';

export const POST = (req: Request) => route(req, async c => createLead(c, await readJson(req)));
