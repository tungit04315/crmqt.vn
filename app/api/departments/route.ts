import { readJson, route } from '@/lib/server/http';
import { createDepartment, listDepartments } from '@/lib/server/users';

export const GET = (req: Request) => route(req, c => listDepartments(c));
export const POST = (req: Request) => route(req, async c => createDepartment(c, await readJson(req)));
