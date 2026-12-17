import { route, readJson } from '@/lib/server/http';
import { setTemplateStatus } from '@/lib/server/contract-templates';

type P = { params: Promise<{ id: string }> };
export const POST = (req: Request, { params }: P) => route(req, async c => setTemplateStatus(c, (await params).id, ((await readJson(req)) as { status?: unknown }).status));
