import { readJson, route } from '@/lib/server/http';
import { createImageFolder } from '@/lib/server/training-images';

export const POST = (req: Request) => route(req, async c => createImageFolder(c, await readJson(req)));
