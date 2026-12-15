import { readJson, route } from '@/lib/server/http';
import { calculate, listPeriods } from '@/lib/server/payroll';

export const GET = (req: Request) => route(req, c => listPeriods(c));
export const POST = (req: Request) => route(req, async c => calculate(c, ((await readJson(req)) as { month?: unknown }).month));
