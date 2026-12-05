import { route } from '@/lib/server/http';
import { colleagues } from '@/lib/server/calendar';

export const GET = (req: Request) => route(req, c => colleagues(c));
