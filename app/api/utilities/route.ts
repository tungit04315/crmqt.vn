import { readJson, route } from '@/lib/server/http';
import { createUtility, listUtilities } from '@/lib/server/utilities';

export const GET = (req: Request) => route(req, c => listUtilities(c));
export const POST = (req: Request) => route(req, async c => createUtility(c, await readJson(req)));
