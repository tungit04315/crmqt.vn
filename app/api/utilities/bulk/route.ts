import { readJson, route } from '@/lib/server/http';
import { bulkUtilities } from '@/lib/server/utilities';

export const POST = (req: Request) => route(req, async c => bulkUtilities(c, await readJson(req)));
