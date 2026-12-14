import { readJson, route } from '@/lib/server/http';
import { getSettings, saveSettings } from '@/lib/server/payroll-settings';

export const GET = (req: Request) => route(req, c => getSettings(c));
export const PUT = (req: Request) => route(req, async c => saveSettings(c, await readJson(req)));
