import { readJson, route } from '@/lib/server/http';
import { getMe, updateMe } from '@/lib/server/me';

export const GET = (req: Request) => route(req, c => getMe(c));
export const PATCH = (req: Request) => route(req, async c => updateMe(c, await readJson(req, 120_000)));
