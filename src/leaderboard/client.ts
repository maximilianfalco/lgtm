import type { Game } from '@/game/game';
import { markSent, saveToken, unsentToken, type Save } from '@/storage/save';
import { currentSave, updateSave } from '@/storage/useSave';
import { ALREADY_SENT, MIN_SOLVERS } from './percentile';
import type { Stats } from './server';

export { MIN_SOLVERS };
export type { Bucket } from './percentile';
export type { Standing } from './standings';
export type Percentile = Stats | { status: 'unavailable' };

const TOKEN_HEADER = 'x-lgtm-token';
const api = (date: string, path: string) => `/api/cases/${date}/${path}`;

export const resultBody = (token: string, game: Game, owner?: string) => ({
  token,
  tries: game.tries.length,
  leadsUsed: game.leadsUsed,
  status: game.status,
  ...(owner && { owner }),
});

export function percentileText(result: Percentile, solved: boolean): string {
  if (result.status === 'ok' && solved && result.percentile !== null) return `Faster than ${result.percentile}% today`;
  return result.status === 'too-few' && solved ? 'Not enough solvers yet' : 'Not ranked today';
}

async function getStats(date: string, token: string | undefined): Promise<Percentile> {
  try {
    const res = await fetch(api(date, 'stats'), { headers: token ? { [TOKEN_HEADER]: token } : {} });
    return res.ok ? await res.json() : { status: 'unavailable' };
  } catch {
    return { status: 'unavailable' };
  }
}

const RETRY_MS = 5000;
// `result` marks a board that waits for a result to be stored first. It is kept until then, so a refetch can't run ahead of it.
type Cached = { board: Promise<Percentile>; failedAt?: number; done?: boolean; result?: boolean };
const boards = new Map<string, Cached>();

// Per account and token too, so switching accounts never shows the last player's row as yours.
function player(date: string) {
  const save = currentSave();
  const token = save.ranked[date]?.token;
  return { key: `${date} ${save.owner ?? ''} ${token ?? ''}`, token };
}

function keep(key: string, board: Promise<Percentile>, result = false) {
  const entry: Cached = { board, result };
  boards.set(key, entry);
  void board.then(b => {
    entry.done = true;
    if (b.status === 'unavailable') entry.failedAt = Date.now();
  });
  return board;
}

/** Drops cached boards after a sync put names on anonymous times, reads in flight too. One still waiting on a result is kept. */
export function forgetBoards() {
  for (const [key, entry] of boards) if (!entry.result || entry.done) boards.delete(key);
}

/** One request per date and player, cached so React `use()` gets the same promise each render. A failed one is retried after a few seconds. */
export function fetchPercentile(date: string): Promise<Percentile> {
  const { key, token } = player(date);
  const hit = boards.get(key);
  return hit && !(hit.failedAt && Date.now() - hit.failedAt > RETRY_MS) ? hit.board : keep(key, getStats(date, token));
}

/** Starts the server clock for today's daily case and keeps the token. A failure just means no ranking. */
export async function openRound(date: string): Promise<void> {
  const owner = currentSave().owner;
  try {
    const res = await fetch(api(date, 'open'), { method: 'POST' });
    if (!res.ok) return;
    const { token } = await res.json();
    // A device that switched accounts meanwhile gets its own token when it opens the case. A login from no account took
    // this game in, so an anonymous reply still fills the day if the game is there and the day has no token yet.
    const ours = (s: Save) => s.owner === owner || (owner === undefined && !s.ranked[date] && s.daily[date] !== undefined);
    updateSave(s => (ours(s) ? saveToken(s, date, token) : s));
  } catch {}
}

/** Sends a finished daily game once. A 409 means the server already has it. Later reads of the board wait for this. */
export function reportResult(date: string, game: Game): void {
  const token = unsentToken(currentSave(), date);
  if (!token) return;
  const { key } = player(date);
  const owner = currentSave().owner;
  const sent = (async () => {
    try {
      const res = await fetch(api(date, 'result'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(resultBody(token, game, currentSave().owner)),
      });
      const resent = res.status === 409 && (await res.json().catch(() => null))?.error === ALREADY_SENT;
      if (res.ok || resent) updateSave(s => markSent(s, date, token, owner));
    } catch {}
    return getStats(date, token);
  })();
  keep(key, sent, true);
}
