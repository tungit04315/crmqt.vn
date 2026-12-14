import { readJson, route } from '@/lib/server/http';
import { createEmployee, listEmployees } from '@/lib/server/hr';

export const GET = (req: Request) => route(req, c => listEmployees(c));
export const POST = (req: Request) => route(req, async c => createEmployee(c, await readJson(req)));
