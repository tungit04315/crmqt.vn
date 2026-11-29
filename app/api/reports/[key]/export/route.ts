import { route } from '@/lib/server/http';
import { exportReport } from '@/lib/server/reports';

type P = { params: Promise<{ key: string }> };
export const GET = (req: Request, { params }: P) => route(req, async c => { const u = new URL(req.url); return exportReport(c, (await params).key, u.searchParams, u.searchParams.get('format') ?? ''); });
