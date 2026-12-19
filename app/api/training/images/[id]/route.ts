import { readJson, publicRoute, route } from '@/lib/server/http';
import { deleteImage, getImageFile, renameOrMoveImage } from '@/lib/server/training-images';

type P = { params: Promise<{ id: string }> };
/** Công khai theo mã ngẫu nhiên (thẻ <img> không gửi được token). */
export const GET = (req: Request, { params }: P) => publicRoute(req, async () => getImageFile((await params).id));
export const PATCH = (req: Request, { params }: P) => route(req, async c => renameOrMoveImage(c, (await params).id, await readJson(req)));
export const DELETE = (req: Request, { params }: P) => route(req, async c => deleteImage(c, (await params).id, new URL(req.url).searchParams.get('force') === '1'));
