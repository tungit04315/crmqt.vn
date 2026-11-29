import { route } from '@/lib/server/http';
import { pendingPlans } from '@/lib/server/receivables';

export const GET = (req: Request) => route(req, async c => ({ items: await pendingPlans(c) }));
