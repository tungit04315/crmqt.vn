import { readJson, route } from '@/lib/server/http';
import { getTemplates, saveTemplates } from '@/lib/server/projects';

export const GET = (req: Request) => route(req, c => getTemplates(c));
export const PUT = (req: Request) => route(req, async c => saveTemplates(c, await readJson(req, 60_000)));
