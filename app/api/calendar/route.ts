import { readJson, route } from '@/lib/server/http';
import { createEvent, listCalendar } from '@/lib/server/calendar';

export const GET = (req: Request) => route(req, c => listCalendar(c, new URL(req.url).searchParams));
export const POST = (req: Request) => route(req, async c => createEvent(c, await readJson(req)));
