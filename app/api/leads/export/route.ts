import { route } from '@/lib/server/http';
import { exportLeads } from '@/lib/server/lead-io';

export const GET = (req: Request) => route(req, c => { const q = new URL(req.url).searchParams; return exportLeads(c, { status: q.get('status'), q: q.get('q') }); });
