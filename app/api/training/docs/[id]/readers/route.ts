import { route } from '@/lib/server/http';
import { trainingReaders } from '@/lib/server/training';

type P = { params: Promise<{ id: string }> };
export const GET = (req: Request, { params }: P) => route(req, async c => trainingReaders(c, (await params).id));
