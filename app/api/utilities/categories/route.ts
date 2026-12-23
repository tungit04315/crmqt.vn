import { readJson, route } from '@/lib/server/http';
import { createUtilityCategory } from '@/lib/server/utilities';

export const POST = (req: Request) => route(req, async c => createUtilityCategory(c, await readJson(req)));
