import { route } from '@/lib/server/http';
import { exportPeriod } from '@/lib/server/payroll-export';

export const GET = (req: Request, { params }: { params: Promise<{ month: string }> }) => route(req, async c => exportPeriod(c, (await params).month, new URL(req.url).searchParams.get('kind')));
