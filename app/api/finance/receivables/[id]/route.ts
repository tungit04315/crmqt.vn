import { route } from '@/lib/server/http';
import { receivableDetail } from '@/lib/server/receivables';

export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) => route(req, async c => receivableDetail(c, (await params).id));
