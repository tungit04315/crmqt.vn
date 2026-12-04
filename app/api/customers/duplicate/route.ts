import { readJson, route } from '@/lib/server/http';
import { findCustomerDuplicate } from '@/lib/server/customer-dup';

export const POST = (req: Request) => route(req, async c => findCustomerDuplicate(c, await readJson(req)));
