import { readJson, route } from '@/lib/server/http';
import { updateUser } from '@/lib/server/users';

type P = { params: Promise<{ id: string }> };
export const PATCH = (req: Request, { params }: P) => route(req, async c => updateUser(c, (await params).id, await readJson(req)));
