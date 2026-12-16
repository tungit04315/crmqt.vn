import { readJson, route } from '@/lib/server/http';
import { importBatch } from '@/lib/server/lead-io';

export const POST = (req: Request) => route(req, async c => importBatch(c, await readJson(req, 400_000)));
