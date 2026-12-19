import { readJson, route } from '@/lib/server/http';
import { createTrainingDoc, listTraining } from '@/lib/server/training';

export const GET = (req: Request) => route(req, c => { const p = new URL(req.url).searchParams; return listTraining(c, { cat: p.get('cat') ?? undefined, q: p.get('q') ?? undefined, tag: p.get('tag') ?? undefined, mine: p.get('mine') === '1' }); });
export const POST = (req: Request) => route(req, async c => createTrainingDoc(c, await readJson(req, 1_300_000)));
