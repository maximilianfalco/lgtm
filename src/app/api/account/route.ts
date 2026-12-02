import { readSession } from '@/account/cookie';
import { accountDeps, currentUser } from '@/account/server';

export async function GET(req: Request) {
  const user = await currentUser(readSession(req), accountDeps());
  return Response.json({ username: user?.username ?? null });
}
