import { serverDeps, submitResult } from '@/leaderboard/server';
import { log } from '@/log/log';

type Params = { params: Promise<{ date: string }> };

export async function POST(req: Request, { params }: Params) {
  const { date } = await params;
  const body = await req.json().catch(() => null);
  const sent = await submitResult(date, body, serverDeps());
  if (!sent.ok) {
    log.warn({ date, route: 'result', status: sent.status, error: sent.error }, 'result rejected');
    return Response.json({ error: sent.error }, { status: sent.status });
  }
  const { tries, status } = body as { tries: number; status: string };
  log.info({ date, route: 'result', timeMs: sent.timeMs, tries, solved: status === 'solved' }, 'result recorded');
  return Response.json({ timeMs: sent.timeMs, board: sent.board });
}
