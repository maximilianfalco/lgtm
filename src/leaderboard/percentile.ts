export const MIN_SOLVERS = 10;
// The result error for a token the server already has. Shared, since the client marks only this one as sent.
export const ALREADY_SENT = 'already sent';
export const BUCKET_MS = 30_000;

export type Entry = { timeMs: number; tries: number; solved: boolean };
export type Bucket = { fromMs: number; toMs: number; count: number };
export type Board =
  | {
      status: 'ok';
      percentile: number | null;
      solvers: number;
      medianMs: number;
      firstTryRate: number;
      buckets: Bucket[];
    }
  | { status: 'too-few'; solvers: number };

/** Today's board. `percentile` is the share of the other solvers who were slower than `mine`, and null for a miss. */
export function board(entries: Entry[], mine?: Entry): Board {
  const times = entries.filter(e => e.solved).map(e => e.timeMs).sort((a, b) => a - b);
  const solvers = times.length;
  if (solvers < MIN_SOLVERS) return { status: 'too-few', solvers };

  const mid = Math.floor(solvers / 2);
  const medianMs = solvers % 2 ? times[mid] : (times[mid - 1] + times[mid]) / 2;
  const firstTryRate = entries.filter(e => e.solved && e.tries === 1).length / solvers;
  const percentile = mine?.solved
    ? Math.round((100 * times.filter(t => t > mine.timeMs).length) / (solvers - 1))
    : null;

  const buckets = Array.from({ length: Math.floor(times[solvers - 1] / BUCKET_MS) + 1 }, (_, i) => ({
    fromMs: i * BUCKET_MS,
    toMs: (i + 1) * BUCKET_MS,
    count: 0,
  }));
  for (const t of times) buckets[Math.floor(t / BUCKET_MS)].count++;

  return { status: 'ok', percentile, solvers, medianMs, firstTryRate, buckets };
}
