import { readJson, route } from '@/lib/server/http';
import { actNotifications, listNotifications } from '@/lib/server/notifications';

export const GET = (req: Request) => route(req, c => listNotifications(c, new URL(req.url).searchParams));
export const POST = (req: Request) => route(req, async c => actNotifications(c, await readJson(req)));
