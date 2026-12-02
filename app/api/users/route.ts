import { readJson, route } from '@/lib/server/http';
import { appOrigin } from '@/lib/server/app-origin';
import { createUser, listUsers } from '@/lib/server/users';

export const GET = (req: Request) => route(req, c => listUsers(c));
export const POST = (req: Request) => route(req, async c => createUser(c, await readJson(req), appOrigin(req)));
