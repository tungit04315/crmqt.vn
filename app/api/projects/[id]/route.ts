import { readJson, route } from '@/lib/server/http';
import { getProject, removeProject, updateProject } from '@/lib/server/projects';

type P = { params: Promise<{ id: string }> };
export const GET = (req: Request, { params }: P) => route(req, async c => getProject(c, (await params).id));
export const PATCH = (req: Request, { params }: P) => route(req, async c => updateProject(c, (await params).id, await readJson(req)));
export const DELETE = (req: Request, { params }: P) => route(req, async c => removeProject(c, (await params).id));
