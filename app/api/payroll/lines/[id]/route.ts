import { readJson, route } from '@/lib/server/http';
import { updateLine } from '@/lib/server/payroll';

export const PATCH = (req: Request, { params }: { params: Promise<{ id: string }> }) => route(req, async c => updateLine(c, (await params).id, await readJson(req)));
