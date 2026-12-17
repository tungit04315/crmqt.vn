import { route } from '@/lib/server/http';
import { nextDocNumber } from '@/lib/server/contracts';

export const GET = (req: Request) => route(req, c => {
  const q = new URL(req.url).searchParams;
  return nextDocNumber(c, q.get('kind') ?? '', q.get('signDate') ?? '', q.get('rep') ?? '', q.get('templateId') ?? '');
});
