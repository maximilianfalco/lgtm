import { notJson, sessionCookie } from '@/account/cookie';
import { accountDeps, logIn } from '@/account/server';
import { log } from '@/log/log';

export async function POST(req: Request) {
  const refused = notJson(req);
  if (refused) return refused;
  const res = await logIn(await req.json().catch(() => null), accountDeps());
  if (!res.ok) {
    log.warn({ route: 'login', status: res.status }, 'log in rejected');
    return Response.json({ error: res.error }, { status: res.status });
  }
  log.info({ route: 'login', username: res.user.username }, 'logged in');
  return Response.json({ username: res.user.username }, { headers: { 'set-cookie': sessionCookie(res.session.token, res.session.expiresAt) } });
}
