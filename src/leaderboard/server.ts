import { randomUUID } from 'node:crypto';
import { MAX_LEADS, MAX_TRIES, leadCostMs } from '@/game/game';
import { board, type Board } from './percentile';
import { defaultStore, type TimesStore } from './store';
import { signToken, verifyToken, type Claims } from './token';

// A case left open longer than this can't post a time.
const MAX_OPEN_MS = 6 * 3_600_000;

type Deps = { store: TimesStore; secret: string; now: number };
type Failure = { ok: false; status: 400 | 401 | 409; error: string };

const todayUtc = (now: number) => new Date(now).toISOString().slice(0, 10);

/** Starts the server's clock for today's case. Archive cases can't be opened here, so replays never post. */
export function openCase(date: string, { secret, now }: Deps): { ok: true; token: string } | Failure {
  if (date !== todayUtc(now)) return { ok: false, status: 400, error: 'not today' };
  return { ok: true, token: signToken({ date, openedAt: now, id: randomUUID() }, secret) };
}

function claimsFor(date: string, token: unknown, { secret, now }: Deps): Claims | null {
  const claims = typeof token === 'string' ? verifyToken(token, secret) : null;
  return claims && claims.date === date && now - claims.openedAt <= MAX_OPEN_MS ? claims : null;
}

const isCount = (n: unknown, max: number): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= max;

/** Records the time once per token. The server works out the time, the player only says how the case ended. */
export async function submitResult(
  date: string,
  body: unknown,
  deps: Deps,
): Promise<{ ok: true; timeMs: number; board: Board } | Failure> {
  const { token, tries, leadsUsed, status } = (body ?? {}) as Record<string, unknown>;
  const claims = claimsFor(date, token, deps);
  if (!claims) return { ok: false, status: 401, error: 'bad token' };
  const valid =
    isCount(tries, MAX_TRIES) &&
    isCount(leadsUsed, MAX_LEADS) &&
    ((status === 'solved' && tries >= 1) || (status === 'missed' && tries === MAX_TRIES));
  if (!valid) return { ok: false, status: 400, error: 'impossible result' };

  const entry = { timeMs: deps.now - claims.openedAt + leadCostMs(leadsUsed), tries, solved: status === 'solved' };
  if (!(await deps.store.add(date, claims.id, entry))) return { ok: false, status: 409, error: 'already sent' };
  return { ok: true, timeMs: entry.timeMs, board: await caseStats(date, token as string, deps) };
}

/** The board for a case. With the player's own token it includes their percentile. */
export async function caseStats(date: string, token: string | null, deps: Deps): Promise<Board> {
  const entries = await deps.store.list(date);
  const claims = token ? verifyToken(token, deps.secret) : null;
  const mine = claims?.date === date ? entries[claims.id] : undefined;
  return board(Object.values(entries), mine);
}

// Without LGTM_SECRET, production refuses to sign. The fallback is for local dev only.
function secret(): string {
  const value = process.env.LGTM_SECRET;
  if (value) return value;
  if (process.env.NODE_ENV === 'production') throw new Error('LGTM_SECRET is not set');
  return 'dev-only-not-a-secret';
}

export const serverDeps = (): Deps => ({ store: defaultStore(), secret: secret(), now: Date.now() });
