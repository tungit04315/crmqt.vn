import { readJson, route } from '@/lib/server/http';
import { deleteLead, updateLead } from '@/lib/server/leads';

type P = { params: Promise<{ id: string }> };
export const PATCH = (req: Request, { params }: P) => route(req, async c => updateLead(c, (await params).id, await readJson(req)));
export const DELETE = (req: Request, { params }: P) => route(req, async c => deleteLead(c, (await params).id));
