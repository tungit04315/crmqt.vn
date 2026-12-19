import { readJson, route } from '@/lib/server/http';
import { deleteTrainingCategory, renameTrainingCategory } from '@/lib/server/training';

type P = { params: Promise<{ id: string }> };
export const PATCH = (req: Request, { params }: P) => route(req, async c => renameTrainingCategory(c, (await params).id, await readJson(req)));
export const DELETE = (req: Request, { params }: P) => route(req, async c => deleteTrainingCategory(c, (await params).id));
