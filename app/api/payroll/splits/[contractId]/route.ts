import { readJson, route } from '@/lib/server/http';
import { saveSplits } from '@/lib/server/commission';

export const PUT = (req: Request, { params }: { params: Promise<{ contractId: string }> }) => route(req, async c => saveSplits(c, (await params).contractId, await readJson(req)));
