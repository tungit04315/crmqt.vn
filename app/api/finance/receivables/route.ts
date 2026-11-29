import { route } from '@/lib/server/http';
import { listReceivables } from '@/lib/server/receivables';

export const GET = (req: Request) => route(req, c => listReceivables(c));
