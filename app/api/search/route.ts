import { route } from '@/lib/server/http';
import { globalSearch } from '@/lib/server/search';

export const GET = (req: Request) => route(req, c => globalSearch(c, new URL(req.url).searchParams.get('q')));
