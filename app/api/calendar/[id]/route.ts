import { readJson, route } from '@/lib/server/http';
import { deleteEvent, updateEvent } from '@/lib/server/calendar';

type Ctx = { params: Promise<{ id: string }> };
export const PATCH = (req: Request, { params }: Ctx) => route(req, async c => updateEvent(c, (await params).id, await readJson(req)));
export const DELETE = (req: Request, { params }: Ctx) => route(req, async c => deleteEvent(c, (await params).id));
