import { notJson, sessionCookie } from '@/account/cookie';
import { accountDeps, signUp } from '@/account/server';
import { log } from '@/log/log';

export async function POST(req: Request) {
  const refused = notJson(req);
  if (refused) return refused;
  const res = await signUp(await req.json().catch(() => null), accountDeps());
  if (!res.ok) {
    log.warn({ route: 'signup', status: res.status }, 'sign up rejected');
    return Response.json({ error: res.error }, { status: res.status });
  }
  log.info({ route: 'signup', username: res.user.username }, 'account created');
  return Response.json(
    { username: res.user.username },
    { status: 201, headers: { 'set-cookie': sessionCookie(res.session.token, res.session.expiresAt) } },
  );
}
