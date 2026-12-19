import { readJson, route } from '@/lib/server/http';
import { createTrainingCategory } from '@/lib/server/training';

export const POST = (req: Request) => route(req, async c => createTrainingCategory(c, await readJson(req)));
