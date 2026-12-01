import { readSession } from '@/account/cookie';
import { accountDeps, logOut } from '@/account/server';

// Only the session ends. Clearing the cookie here could wipe a newer login another tab made while this was out.
export async function POST(req: Request) {
  await logOut(readSession(req), accountDeps());
  return new Response(null, { status: 204 });
}
