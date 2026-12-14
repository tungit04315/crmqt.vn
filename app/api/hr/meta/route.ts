import { route } from '@/lib/server/http';
import { hrMeta } from '@/lib/server/hr';

export const GET = (req: Request) => route(req, c => hrMeta(c));
