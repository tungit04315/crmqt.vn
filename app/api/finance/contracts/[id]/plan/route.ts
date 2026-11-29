import { readJson, route } from '@/lib/server/http';
import { createPlan, planSuggestion } from '@/lib/server/receivables';

export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) => route(req, async c => planSuggestion(c, (await params).id));
export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) => route(req, async c => createPlan(c, (await params).id, await readJson(req)));
