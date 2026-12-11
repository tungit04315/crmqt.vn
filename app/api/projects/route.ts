import { readJson, route } from '@/lib/server/http';
import { createProject, listProjects } from '@/lib/server/projects';

export const GET = (req: Request) => route(req, c => { const q = new URL(req.url).searchParams; return listProjects(c, { customerId: q.get('customerId') ?? undefined, contractId: q.get('contractId') ?? undefined }); });
export const POST = (req: Request) => route(req, async c => createProject(c, await readJson(req)));
