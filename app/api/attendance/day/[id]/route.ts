import { readJson, route } from '@/lib/server/http';
import { adjust } from '@/lib/server/attendance';

export const PATCH = (req: Request, { params }: { params: Promise<{ id: string }> }) => route(req, async c => adjust(c, (await params).id, await readJson(req)));
