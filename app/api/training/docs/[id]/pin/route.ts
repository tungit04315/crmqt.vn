import { readJson, route } from '@/lib/server/http';
import { pinTrainingDoc } from '@/lib/server/training';

type P = { params: Promise<{ id: string }> };
export const POST = (req: Request, { params }: P) => route(req, async c => pinTrainingDoc(c, (await params).id, await readJson(req)));
