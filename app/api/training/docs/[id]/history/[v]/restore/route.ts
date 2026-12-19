import { readJson, route } from '@/lib/server/http';
import { restoreTrainingVersion } from '@/lib/server/training';

type P = { params: Promise<{ id: string; v: string }> };
export const POST = (req: Request, { params }: P) => route(req, async c => { const { id, v } = await params; return restoreTrainingVersion(c, id, Number(v) || 0, await readJson(req)); });
