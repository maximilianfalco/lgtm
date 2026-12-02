const USERNAME = /^[a-z0-9_-]{3,20}$/;

export function checkUsername(raw: unknown): { ok: true; username: string } | { ok: false; error: string } {
  const username = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return USERNAME.test(username) ? { ok: true, username } : { ok: false, error: 'Usernames are 3 to 20 letters, numbers, _ or -.' };
}

export const MAX_PASSWORD = 200;

export const checkPassword = (raw: unknown): raw is string => typeof raw === 'string' && raw.length >= 8 && raw.length <= MAX_PASSWORD;
