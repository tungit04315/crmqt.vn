import { route, readJson } from '@/lib/server/http';
import { getTemplate, saveTemplate } from '@/lib/server/contract-templates';

type P = { params: Promise<{ id: string }> };
export const GET = (req: Request, { params }: P) => route(req, async c => getTemplate(c, (await params).id));
export const PUT = (req: Request, { params }: P) => route(req, async c => saveTemplate(c, (await params).id, await readJson(req, 200_000)));
