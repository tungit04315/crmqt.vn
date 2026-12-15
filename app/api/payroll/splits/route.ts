import { route } from '@/lib/server/http';
import { listSplits } from '@/lib/server/commission';

export const GET = (req: Request) => route(req, c => listSplits(c));
