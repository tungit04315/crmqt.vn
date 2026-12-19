import { readJson, route } from '@/lib/server/http';
import { createTrainingCategory, listTrainingCategories } from '@/lib/server/training';

export const GET = (req: Request) => route(req, c => listTrainingCategories(c));
export const POST = (req: Request) => route(req, async c => createTrainingCategory(c, await readJson(req)));
