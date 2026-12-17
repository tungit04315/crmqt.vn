import { route } from '@/lib/server/http';
import { listTemplateHistory } from '@/lib/server/contract-templates';

type P = { params: Promise<{ id: string }> };
export const GET = (req: Request, { params }: P) => route(req, async c => listTemplateHistory(c, (await params).id));
