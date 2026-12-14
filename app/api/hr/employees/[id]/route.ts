import { readJson, route } from '@/lib/server/http';
import { getEmployee, updateEmployee } from '@/lib/server/hr';

type P = { params: Promise<{ id: string }> };
export const GET = (req: Request, { params }: P) => route(req, async c => getEmployee(c, (await params).id));
export const PATCH = (req: Request, { params }: P) => route(req, async c => updateEmployee(c, (await params).id, await readJson(req)));
