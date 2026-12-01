import { route } from '@/lib/server/http';
import { dashboard } from '@/lib/server/dashboard';

export const GET = (req: Request) => route(req, c => dashboard(c, new URL(req.url).searchParams));
