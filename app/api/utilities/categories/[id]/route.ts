import { readJson, route } from '@/lib/server/http';
import { deleteUtilityCategory, updateUtilityCategory } from '@/lib/server/utilities';

type P = { params: Promise<{ id: string }> };
export const PATCH = (req: Request, { params }: P) => route(req, async c => updateUtilityCategory(c, (await params).id, await readJson(req)));
export const DELETE = (req: Request, { params }: P) => route(req, async c => deleteUtilityCategory(c, (await params).id));
