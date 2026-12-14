import { route } from '@/lib/server/http';
import { importUsers } from '@/lib/server/hr';

export const POST = (req: Request) => route(req, c => importUsers(c));
