import { route } from '@/lib/server/http';
import { today } from '@/lib/server/attendance';

export const GET = (req: Request) => route(req, c => today(c));
