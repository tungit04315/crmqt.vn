import { readJson, route } from '@/lib/server/http';
import { deleteUtility, updateUtility } from '@/lib/server/utilities';

type P = { params: Promise<{ id: string }> };
export const PATCH = (req: Request, { params }: P) => route(req, async c => updateUtility(c, (await params).id, await readJson(req)));
export const DELETE = (req: Request, { params }: P) => route(req, async c => deleteUtility(c, (await params).id));
