import { route } from '@/lib/server/http';
import { listLeadHistory } from '@/lib/server/leads';

export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) => route(req, async c => listLeadHistory(c, (await params).id));
