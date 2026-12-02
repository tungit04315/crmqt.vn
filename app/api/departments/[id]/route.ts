import { readJson, route } from '@/lib/server/http';
import { deleteDepartment, renameDepartment } from '@/lib/server/users';

type P = { params: Promise<{ id: string }> };
export const PATCH = (req: Request, { params }: P) => route(req, async c => renameDepartment(c, (await params).id, await readJson(req)));
export const DELETE = (req: Request, { params }: P) => route(req, async c => deleteDepartment(c, (await params).id));
