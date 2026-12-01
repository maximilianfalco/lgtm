import { createHmac, timingSafeEqual } from 'node:crypto';

// `openedAt` is the server's clock when the case was opened, so the player can't pick their own start time.
export type Claims = { date: string; openedAt: number; id: string };

const mac = (payload: string, secret: string) => createHmac('sha256', secret).update(payload).digest('base64url');

export function signToken(claims: Claims, secret: string): string {
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `${payload}.${mac(payload, secret)}`;
}

export function verifyToken(token: string, secret: string): Claims | null {
  const [payload, sig, ...rest] = token.split('.');
  if (!payload || !sig || rest.length) return null;
  const want = Buffer.from(mac(payload, secret));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString());
    const ok =
      typeof claims?.date === 'string' && typeof claims.openedAt === 'number' && typeof claims.id === 'string';
    return ok ? { date: claims.date, openedAt: claims.openedAt, id: claims.id } : null;
  } catch {
    return null;
  }
}
