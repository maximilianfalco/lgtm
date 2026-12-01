import { randomUUID } from 'node:crypto';
import { MAX_LEADS, MAX_TRIES, leadCostMs } from '@/game/game';
import { ALREADY_SENT, board, type Board } from './percentile';
import { standings, type Standing } from './standings';
import { defaultStore, type Player, type TimesStore } from './store';
import { signToken, verifyToken, type Claims } from './token';

// A case left open longer than this can't post a time.
const MAX_OPEN_MS = 6 * 3_600_000;

type Deps = { store: TimesStore; secret: string; now: number; player?: Player };
export type Stats = Board & { standings: Standing[] };
type Failure = { ok: false; status: 400 | 401 | 403 | 409; error: string };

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
): Promise<{ ok: true; timeMs: number; board: Stats } | Failure> {
  const { token, tries, leadsUsed, status, owner } = (body ?? {}) as Record<string, unknown>;
  const claims = claimsFor(date, token, deps);
  if (!claims) return { ok: false, status: 401, error: 'bad token' };
  // The cookie can belong to someone another tab just logged in as, while this tab still plays the last account's game.
  if (deps.player && typeof owner === 'string' && owner !== deps.player.username) return { ok: false, status: 403, error: 'result belongs to another account' };
  const valid =
    isCount(tries, MAX_TRIES) &&
    isCount(leadsUsed, MAX_LEADS) &&
    ((status === 'solved' && tries >= 1) || (status === 'missed' && tries === MAX_TRIES));
  if (!valid) return { ok: false, status: 400, error: 'impossible result' };

  const entry = { timeMs: deps.now - claims.openedAt + leadCostMs(leadsUsed), tries, solved: status === 'solved' };
  if (!(await deps.store.add(date, claims.id, entry, deps.player))) {
    // A resent token was stored, so the client marks it sent. A player's second device was not, so its token stays unsent.
    const resent = (await deps.store.list(date))[claims.id] !== undefined;
    return { ok: false, status: 409, error: resent ? ALREADY_SENT : 'you already have a time today' };
  }
  return { ok: true, timeMs: entry.timeMs, board: await caseStats(date, token as string, deps) };
}

/** The board for a case. With the player's own token it includes their percentile and marks their row. */
export async function caseStats(date: string, token: string | null, deps: Deps): Promise<Stats> {
  const entries = await deps.store.list(date);
  const claims = token ? verifyToken(token, deps.secret) : null;
  const mineId = claims?.date === date ? claims.id : undefined;
  return { ...board(Object.values(entries), mineId ? entries[mineId] : undefined), standings: standings(entries, mineId) };
}

// A sync can carry any number of tokens. Only this many are claimed per request, so it can't flood the db.
export const MAX_CLAIMS = 40;

/** Names the anonymous times behind these tokens after the player. Returns, per day, which of these tokens the player owns. */
export async function claimTimes(player: Player, tokens: string[], deps: Deps): Promise<Record<string, string>> {
  const byDate = new Map<string, Map<string, string>>();
  for (const token of [...new Set(tokens)].slice(0, MAX_CLAIMS)) {
    const claims = verifyToken(token, deps.secret);
    if (!claims) continue;
    await deps.store.claim(claims.date, claims.id, player);
    if (!byDate.has(claims.date)) byDate.set(claims.date, new Map());
    byDate.get(claims.date)!.set(claims.id, token);
  }
  const owned: Record<string, string> = {};
  for (const [date, ids] of byDate) {
    const id = await deps.store.ownedId(date, player);
    const token = id && ids.get(id);
    if (token) owned[date] = token;
  }
  return owned;
}

// Without LGTM_SECRET, production refuses to sign. The fallback is for local dev only.
function secret(): string {
  const value = process.env.LGTM_SECRET;
  if (value) return value;
  if (process.env.NODE_ENV === 'production') throw new Error('LGTM_SECRET is not set');
  return 'dev-only-not-a-secret';
}

export const serverDeps = (): Deps => ({ store: defaultStore(), secret: secret(), now: Date.now() });
