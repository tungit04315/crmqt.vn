import { readJson, route } from '@/lib/server/http';
import { getProfile, saveProfile } from '@/lib/server/payroll';

type P = { params: Promise<{ employeeId: string }> };
export const GET = (req: Request, { params }: P) => route(req, async c => getProfile(c, (await params).employeeId));
export const PUT = (req: Request, { params }: P) => route(req, async c => saveProfile(c, (await params).employeeId, await readJson(req)));
