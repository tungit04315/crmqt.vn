import { route } from '@/lib/server/http';
import { markTrainingRead } from '@/lib/server/training';

type P = { params: Promise<{ id: string }> };
export const POST = (req: Request, { params }: P) => route(req, async c => markTrainingRead(c, (await params).id));
