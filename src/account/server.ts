import { createHash, randomBytes } from 'node:crypto';
import { emptySave, mergeSaves, parseSave, type Save } from '@/storage/save';
import { hashPassword, verifyPassword } from './password';
import { MAX_PASSWORD, checkPassword, checkUsername } from './rules';
import { MAX_CLAIMS } from '@/leaderboard/server';
import { accountStore, type AccountStore, type User } from './store';

const SESSION_MS = 30 * 86_400_000;

type Deps = { accounts: AccountStore; now: number };
type Failure = { ok: false; status: 400 | 401 | 403 | 409; error: string };
type LoggedIn = { ok: true; user: User; session: { token: string; expiresAt: Date } };

// The store keeps only this hash, so a db leak can't log anyone in.
const sessionId = (token: string) => createHash('sha256').update(token).digest('base64url');

async function startSession(user: User, { accounts, now }: Deps): Promise<LoggedIn> {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(now + SESSION_MS);
  await accounts.addSession(sessionId(token), user.id, expiresAt);
  return { ok: true, user, session: { token, expiresAt } };
}

const fields = (body: unknown) => (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;

export async function signUp(body: unknown, deps: Deps): Promise<LoggedIn | Failure> {
  const { username, password } = fields(body);
  const name = checkUsername(username);
  if (!name.ok) return { ok: false, status: 400, error: name.error };
  if (!checkPassword(password)) return { ok: false, status: 400, error: 'Passwords need at least 8 characters.' };
  const user = await deps.accounts.createUser(name.username, await hashPassword(password));
  if (!user) return { ok: false, status: 409, error: 'That username is taken.' };
  return startSession(user, deps);
}

// An unknown name is checked against this, so it takes as long as a wrong password.
let nobody: Promise<string> | undefined;

export async function logIn(body: unknown, deps: Deps): Promise<LoggedIn | Failure> {
  const { username, password } = fields(body);
  const name = checkUsername(username);
  const found = name.ok ? await deps.accounts.findUser(name.username) : undefined;
  const stored = found?.passwordHash ?? (await (nobody ??= hashPassword('no such user')));
  const ok = typeof password === 'string' && password.length <= MAX_PASSWORD && (await verifyPassword(password, stored));
  if (!found || !ok) return { ok: false, status: 401, error: 'Wrong username or password.' };
  return startSession({ id: found.id, username: found.username }, deps);
}

export async function currentUser(token: string | undefined, { accounts, now }: Deps): Promise<User | null> {
  return token ? ((await accounts.sessionUser(sessionId(token), new Date(now))) ?? null) : null;
}

export async function logOut(token: string | undefined, { accounts }: Deps): Promise<void> {
  if (token) await accounts.removeSession(sessionId(token));
}

const SYNC_TRIES = 3;
// Half the claim cap, so each new token can bring the account's rival token for its day along.
const CLAIM_BATCH = MAX_CLAIMS / 2;

/** Merges the device save into the account. Claims run first, today's and yesterday's on every sync since a result can land late,
 *  in batches the next syncs carry on. A write that lost a race to another device reads and merges again. */
export async function syncProgress(
  user: User,
  body: unknown,
  { accounts, now }: Deps,
  claim: (tokens: string[]) => Promise<Record<string, string>>,
): Promise<{ ok: true; save: Save } | Failure> {
  const device = parseSave(fields(body).save);
  if (!device) return { ok: false, status: 400, error: 'bad save' };
  // A tab can still hold one account's save after another tab logged in as someone else, on the same cookie.
  if (device.owner && device.owner !== user.username) return { ok: false, status: 403, error: 'save belongs to another account' };
  const [yesterday, today] = [now - 86_400_000, now].map(t => new Date(t).toISOString().slice(0, 10));
  for (let i = 0; i < SYNC_TRIES; i++) {
    const stored = await accounts.progress(user.id);
    const account = parseSave(stored?.save) ?? emptySave();
    const known = new Set(Object.values(account.ranked).map(r => r.token));
    const merged = mergeSaves(device, account);
    const recent = (date: string) => date >= yesterday && date <= today;
    const fresh = Object.entries(device.ranked).filter(([date, r]) => recent(date) || !known.has(r.token));
    const ordered = [...fresh.filter(([date]) => recent(date)), ...fresh.filter(([date]) => !recent(date))];
    const [tokens, later] = [ordered.slice(0, CLAIM_BATCH), ordered.slice(CLAIM_BATCH)];
    // When the account holds another token for the same day, both are checked, since either may be the one with a result.
    const rivals = tokens.flatMap(([date, r]) => {
      const theirs = account.ranked[date]?.token;
      return theirs && theirs !== r.token ? [theirs] : [];
    });
    // The account's own recent tokens too: a result can land after its token reached the account, then a fresh device logs in.
    const storedRecent = Object.entries(account.ranked).filter(([date]) => recent(date) && !device.ranked[date]).map(([, r]) => r.token);
    const owned = await claim([...tokens.map(([, r]) => r.token), ...rivals, ...storedRecent]);
    // The leaderboard decides which token a day keeps, so YOU and the percentile point at the row the account owns.
    const ranked = { ...merged.ranked, ...Object.fromEntries(Object.entries(owned).map(([date, token]) => [date, { token, sent: true }])) };
    // Tokens past this batch stay off the account, so they still count as new and the next sync claims them.
    for (const [date] of later) {
      if (account.ranked[date]) ranked[date] = account.ranked[date];
      else delete ranked[date];
    }
    const save = { ...merged, ranked };
    if (await accounts.saveProgress(user.id, save, stored?.version)) return { ok: true, save };
  }
  return { ok: false, status: 409, error: 'busy, try again' };
}

export const accountDeps = (): Deps => ({ accounts: accountStore(), now: Date.now() });
