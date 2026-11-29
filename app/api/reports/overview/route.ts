import { route } from '@/lib/server/http';
import { reportOverview } from '@/lib/server/reports';

export const GET = (req: Request) => route(req, c => reportOverview(c, new URL(req.url).searchParams));
