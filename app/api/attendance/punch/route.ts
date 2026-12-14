import { readJson, route } from '@/lib/server/http';
import { punch } from '@/lib/server/attendance';

export const POST = (req: Request) => route(req, async c => punch(c, await readJson(req)));
