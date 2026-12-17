import { route, readJson } from '@/lib/server/http';
import { restoreTemplateVersion } from '@/lib/server/contract-templates';

type P = { params: Promise<{ id: string }> };
export const POST = (req: Request, { params }: P) => route(req, async c => restoreTemplateVersion(c, (await params).id, ((await readJson(req)) as { version?: unknown }).version));
