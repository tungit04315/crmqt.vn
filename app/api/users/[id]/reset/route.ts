import { route } from '@/lib/server/http';
import { appOrigin } from '@/lib/server/app-origin';
import { resetLink } from '@/lib/server/users';

type P = { params: Promise<{ id: string }> };
export const POST = (req: Request, { params }: P) => route(req, async c => resetLink(c, (await params).id, appOrigin(req)));
