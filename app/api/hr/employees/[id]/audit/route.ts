import { route } from '@/lib/server/http';
import { listAudit } from '@/lib/server/hr';

export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) => route(req, async c => listAudit(c, (await params).id));
