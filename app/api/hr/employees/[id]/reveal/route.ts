import { readJson, route } from '@/lib/server/http';
import { revealField } from '@/lib/server/hr';

export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) => route(req, async c => { const b = (await readJson(req)) as { field?: unknown }; return revealField(c, (await params).id, b.field); });
