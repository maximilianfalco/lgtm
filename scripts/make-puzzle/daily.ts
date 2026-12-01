import { log } from '../../src/log/log';
import type { PuzzleStore } from '../../src/puzzle/store';
import { addDays } from '../../src/puzzle/today';

/** Makes today's and tomorrow's case when missing, so the UTC day change never finds an empty day. One failed day does not stop the other. */
export async function ensureUpcoming({ store, today, make }: { store: PuzzleStore; today: string; make: (date: string) => Promise<unknown> }) {
  const made: string[] = [];
  const failed: { date: string; error: string }[] = [];
  for (const date of [today, addDays(today, 1)]) {
    if (await store.forDate(date)) continue;
    try {
      await make(date);
      made.push(date);
    } catch (error) {
      if (await store.forDate(date)) {
        log.info({ date }, 'another run made this day');
        continue;
      }
      log.error({ err: error, date }, 'daily puzzle failed');
      failed.push({ date, error: (error as Error).message });
    }
  }
  return { made, failed };
}
