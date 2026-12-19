import { readJson, route } from '@/lib/server/http';
import { listImageLibrary, uploadImage } from '@/lib/server/training-images';

export const GET = (req: Request) => route(req, c => { const u = new URL(req.url); return listImageLibrary(c, { folder: u.searchParams.get('folder') ?? undefined, q: u.searchParams.get('q') ?? undefined }); });
export const POST = (req: Request) => route(req, async c => uploadImage(c, await readJson(req, 1_300_000)));
