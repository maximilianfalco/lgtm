import { afterEach, describe, expect, test, vi } from 'vitest';
import { readSession, sessionCookie } from './cookie';

afterEach(() => vi.unstubAllEnvs());

describe('session cookie', () => {
  test('is Secure in production only', () => {
    const expires = new Date('2026-12-31T00:00:00Z');
    expect(sessionCookie('abc', expires)).toBe('lgtm_session=abc; Path=/; Expires=Thu, 31 Dec 2026 00:00:00 GMT; HttpOnly; SameSite=Lax');
    vi.stubEnv('NODE_ENV', 'production');
    expect(sessionCookie('abc', expires)).toContain('; HttpOnly; SameSite=Lax; Secure');
  });

  test('is read from among other cookies, and an empty one is none', () => {
    const req = (cookie: string) => new Request('http://x', { headers: { cookie } });
    expect(readSession(req('theme=dark; lgtm_session=tok=en; skip=1'))).toBe('tok=en');
    expect(readSession(req('lgtm_session='))).toBeUndefined();
    expect(readSession(new Request('http://x'))).toBeUndefined();
  });
});
