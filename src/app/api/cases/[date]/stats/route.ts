import { caseStats, serverDeps } from '@/leaderboard/server';
import { log } from '@/log/log';

type Params = { params: Promise<{ date: string }> };

// The token goes in a header, not the URL, so it doesn't end up in logs.
export async function GET(req: Request, { params }: Params) {
  const { date } = await params;
  const board = await caseStats(date, req.headers.get('x-lgtm-token'), serverDeps());
  log.debug({ date, route: 'stats', status: board.status, solvers: board.solvers }, 'stats read');
  return Response.json(board);
}
