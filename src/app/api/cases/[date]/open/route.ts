import { openCase, serverDeps } from '@/leaderboard/server';
import { log } from '@/log/log';

type Params = { params: Promise<{ date: string }> };

export async function POST(_req: Request, { params }: Params) {
  const { date } = await params;
  const opened = openCase(date, serverDeps());
  if (!opened.ok) {
    log.warn({ date, route: 'open', status: opened.status, error: opened.error }, 'open rejected');
    return Response.json({ error: opened.error }, { status: opened.status });
  }
  log.info({ date, route: 'open' }, 'case opened');
  return Response.json({ token: opened.token });
}
