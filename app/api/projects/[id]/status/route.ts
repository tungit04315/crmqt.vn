import { readJson, route } from '@/lib/server/http';
import { changeProjectStatus } from '@/lib/server/projects';

export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) => route(req, async c => changeProjectStatus(c, (await params).id, await readJson(req)));
