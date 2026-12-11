import { readJson, route } from '@/lib/server/http';
import { updatePhases } from '@/lib/server/projects';

export const PUT = (req: Request, { params }: { params: Promise<{ id: string }> }) => route(req, async c => updatePhases(c, (await params).id, await readJson(req)));
