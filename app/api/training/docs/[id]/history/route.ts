import { route } from '@/lib/server/http';
import { listTrainingHistory } from '@/lib/server/training';

type P = { params: Promise<{ id: string }> };
export const GET = (req: Request, { params }: P) => route(req, async c => listTrainingHistory(c, (await params).id));
