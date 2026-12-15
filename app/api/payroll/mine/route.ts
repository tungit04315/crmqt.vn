import { route } from '@/lib/server/http';
import { myPayslips } from '@/lib/server/payroll';

export const GET = (req: Request) => route(req, c => myPayslips(c));
