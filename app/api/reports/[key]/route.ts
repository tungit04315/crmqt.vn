import { route } from '@/lib/server/http';
import { runReport } from '@/lib/server/reports';

type P = { params: Promise<{ key: string }> };
export const GET = (req: Request, { params }: P) => route(req, async c => runReport(c, (await params).key, new URL(req.url).searchParams));
