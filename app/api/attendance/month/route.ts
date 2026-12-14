import { route } from '@/lib/server/http';
import { month } from '@/lib/server/attendance';

export const GET = (req: Request) => route(req, c => { const q = new URL(req.url).searchParams; return month(c, { month: q.get('month'), employeeId: q.get('employeeId') }); });
