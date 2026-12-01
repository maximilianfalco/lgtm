import { notJson, readSession } from '@/account/cookie';
import { accountDeps, currentUser, syncProgress } from '@/account/server';
import { claimTimes, serverDeps } from '@/leaderboard/server';
import { log } from '@/log/log';

// A full year of games is well under this. Anything bigger is not a real save.
const MAX_BODY_CHARS = 512_000;

export async function PUT(req: Request) {
  const deps = accountDeps();
  const user = await currentUser(readSession(req), deps);
  if (!user) return Response.json({ error: 'not logged in' }, { status: 401 });
  const refused = notJson(req);
  if (refused) return refused;
  const text = await req.text();
  if (text.length > MAX_BODY_CHARS) return Response.json({ error: 'too big' }, { status: 413 });
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {}
  const synced = await syncProgress(user, body, deps, tokens => claimTimes(user, tokens, serverDeps()));
  if (!synced.ok) return Response.json({ error: synced.error }, { status: synced.status });
  log.debug({ route: 'progress', username: user.username }, 'progress synced');
  return Response.json({ save: synced.save });
}
