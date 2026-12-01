import { handleSchedule } from '@vercel/schedules';
import { log } from '@/log/log';
import { puzzleStore } from '@/puzzle/store';
import { todayUtc } from '@/puzzle/today';
import { ensureUpcoming } from '../../../../../scripts/make-puzzle/daily';
import { makeAndSave } from '../../../../../scripts/make-puzzle/save';
import { sandboxRunner } from '../../../../../scripts/proof/sandbox';

export const maxDuration = 300;
const BUDGET_MS = 270_000;

export const POST = handleSchedule(async ({ name, executionId }) => {
  const signal = AbortSignal.timeout(BUDGET_MS);
  const { made, failed } = await ensureUpcoming({ store: puzzleStore(), today: todayUtc(), make: date => makeAndSave(date, { run: sandboxRunner, signal }) });
  log.info({ schedule: name, executionId, made, failed }, 'daily cases job finished');
  if (failed.length) throw new Error(`daily cases failed: ${failed.map(f => f.date).join(', ')}`);
});
