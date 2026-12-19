import { readJson, route } from '@/lib/server/http';
import { deleteTrainingDoc, getTrainingDoc, updateTrainingDoc } from '@/lib/server/training';

type P = { params: Promise<{ id: string }> };
export const GET = (req: Request, { params }: P) => route(req, async c => getTrainingDoc(c, (await params).id));
export const PATCH = (req: Request, { params }: P) => route(req, async c => updateTrainingDoc(c, (await params).id, await readJson(req, 1_300_000)));
export const DELETE = (req: Request, { params }: P) => route(req, async c => deleteTrainingDoc(c, (await params).id));
