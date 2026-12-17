import { route, readJson } from '@/lib/server/http';
import { listTemplates, saveTemplate } from '@/lib/server/contract-templates';

export const GET = (req: Request) => route(req, c => listTemplates(c));
export const POST = (req: Request) => route(req, async c => saveTemplate(c, null, await readJson(req, 200_000)));
