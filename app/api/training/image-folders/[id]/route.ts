import { readJson, route } from '@/lib/server/http';
import { deleteImageFolder, renameImageFolder } from '@/lib/server/training-images';

type P = { params: Promise<{ id: string }> };
export const PATCH = (req: Request, { params }: P) => route(req, async c => renameImageFolder(c, (await params).id, await readJson(req)));
export const DELETE = (req: Request, { params }: P) => route(req, async c => deleteImageFolder(c, (await params).id));
