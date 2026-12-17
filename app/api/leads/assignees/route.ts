import { route } from '@/lib/server/http';
import { listLeadAssignees } from '@/lib/server/leads';

export const GET = (req: Request) => route(req, c => listLeadAssignees(c));
