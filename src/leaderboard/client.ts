import type { Game } from '@/game/game';
import { markSent, saveToken, unsentToken } from '@/storage/save';
import { currentSave, updateSave } from '@/storage/useSave';
import { MIN_SOLVERS, type Board } from './percentile';

export { MIN_SOLVERS };
export type { Bucket } from './percentile';
export type Percentile = Board | { status: 'unavailable' };

const TOKEN_HEADER = 'x-lgtm-token';
const api = (date: string, path: string) => `/api/cases/${date}/${path}`;

export const resultBody = (token: string, game: Game) => ({
  token,
  tries: game.tries.length,
  leadsUsed: game.leadsUsed,
  status: game.status,
});

export function percentileText(result: Percentile, solved: boolean): string {
  if (result.status === 'ok' && solved && result.percentile !== null) return `Faster than ${result.percentile}% today`;
  return result.status === 'too-few' && solved ? 'Not enough solvers yet' : 'Not ranked today';
}

async function getStats(date: string): Promise<Percentile> {
  try {
    const token = currentSave().ranked[date]?.token;
    const res = await fetch(api(date, 'stats'), { headers: token ? { [TOKEN_HEADER]: token } : {} });
    return res.ok ? await res.json() : { status: 'unavailable' };
  } catch {
    return { status: 'unavailable' };
  }
}

const RETRY_MS = 5000;
const boards = new Map<string, { board: Promise<Percentile>; failedAt?: number }>();

function keep(date: string, board: Promise<Percentile>) {
  const entry: { board: Promise<Percentile>; failedAt?: number } = { board };
  boards.set(date, entry);
  void board.then(b => {
    if (b.status === 'unavailable') entry.failedAt = Date.now();
  });
  return board;
}

/** One request per date, cached so React `use()` gets the same promise each render. A failed one is retried after a few seconds. */
export function fetchPercentile(date: string): Promise<Percentile> {
  const hit = boards.get(date);
  return hit && !(hit.failedAt && Date.now() - hit.failedAt > RETRY_MS) ? hit.board : keep(date, getStats(date));
}

/** Starts the server clock for today's daily case and keeps the token. A failure just means no ranking. */
export async function openRound(date: string): Promise<void> {
  try {
    const res = await fetch(api(date, 'open'), { method: 'POST' });
    if (!res.ok) return;
    const { token } = await res.json();
    updateSave(s => saveToken(s, date, token));
  } catch {}
}

/** Sends a finished daily game once. A 409 means the server already has it. Later reads of the board wait for this. */
export function reportResult(date: string, game: Game): void {
  const token = unsentToken(currentSave(), date);
  if (!token) return;
  const sent = (async () => {
    try {
      const res = await fetch(api(date, 'result'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(resultBody(token, game)),
      });
      if (res.ok || res.status === 409) updateSave(s => markSent(s, date));
    } catch {}
    return getStats(date);
  })();
  keep(date, sent);
}
