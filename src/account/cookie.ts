export const SESSION_COOKIE = 'lgtm_session';

// HttpOnly keeps it from page scripts. Lax keeps other sites from posting with it.
const cookie = (value: string, expires: Date) =>
  `${SESSION_COOKIE}=${value}; Path=/; Expires=${expires.toUTCString()}; HttpOnly; SameSite=Lax${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`;

export const sessionCookie = (token: string, expiresAt: Date) => cookie(token, expiresAt);

export function readSession(req: Request): string | undefined {
  for (const part of req.headers.get('cookie')?.split(';') ?? []) {
    const [name, ...value] = part.trim().split('=');
    if (name === SESSION_COOKIE) return value.join('=') || undefined;
  }
}

// A form on another site can only send text, not json, so json-only routes can't be posted to cross-site.
export const notJson = (req: Request) =>
  req.headers.get('content-type')?.split(';')[0].trim() === 'application/json' ? null : Response.json({ error: 'send json' }, { status: 415 });
