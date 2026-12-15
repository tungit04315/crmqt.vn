import { route } from '@/lib/server/http';
import { getPeriod } from '@/lib/server/payroll';

export const GET = (req: Request, { params }: { params: Promise<{ month: string }> }) => route(req, async c => getPeriod(c, (await params).month));
