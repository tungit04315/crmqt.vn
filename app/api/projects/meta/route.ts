import { route } from '@/lib/server/http';
import { projectMeta } from '@/lib/server/projects';

export const GET = (req: Request) => route(req, c => projectMeta(c));
