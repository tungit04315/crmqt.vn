import { route } from '@/lib/server/http';
import { getTrainingHistoryVersion } from '@/lib/server/training';

type P = { params: Promise<{ id: string; v: string }> };
export const GET = (req: Request, { params }: P) => route(req, async c => { const { id, v } = await params; return getTrainingHistoryVersion(c, id, Number(v) || 0); });
