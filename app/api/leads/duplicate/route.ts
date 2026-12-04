import { readJson, route } from '@/lib/server/http';
import { findLeadDuplicate } from '@/lib/server/customer-dup';

export const POST = (req: Request) => route(req, async c => findLeadDuplicate(c, await readJson(req)));
