import { route } from '@/lib/server/http';
import { createZaloLink, unlinkZalo, zaloStatus } from '@/lib/server/zalo';

export const GET = (req: Request) => route(req, c => zaloStatus(c));
export const POST = (req: Request) => route(req, c => createZaloLink(c));
export const DELETE = (req: Request) => route(req, c => unlinkZalo(c));
