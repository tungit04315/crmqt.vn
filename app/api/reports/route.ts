import { route } from '@/lib/server/http';
import { reportCenter } from '@/lib/server/reports';

export const GET = (req: Request) => route(req, c => reportCenter(c));
