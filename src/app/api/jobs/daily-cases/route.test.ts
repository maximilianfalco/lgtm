import { afterEach, describe, expect, test, vi } from 'vitest';
import { MemoryPuzzles } from '@/puzzle/store';
import { addDays, todayUtc } from '@/puzzle/today';

const { makeAndSave, store } = vi.hoisted(() => ({ makeAndSave: vi.fn(), store: { current: undefined as unknown } }));
vi.mock('../../../../../scripts/make-puzzle/save', () => ({ makeAndSave }));
vi.mock('../../../../../scripts/proof/sandbox', () => ({ sandboxRunner: 'sandbox-runner' }));
vi.mock('@/puzzle/store', async original => ({ ...(await original<object>()), puzzleStore: () => store.current }));

const { POST } = await import('./route');

const dispatch = () =>
  new Request('http://x/api/jobs/daily-cases', {
    method: 'POST',
    headers: {
      'ce-specversion': '1.0',
      'ce-type': 'com.vercel.schedule.v1beta',
      'ce-source': 'vercel',
      'ce-id': 'exec_1',
      'ce-vssscheduledat': new Date().toISOString(),
      'ce-vssscheduleid': 'sch_1',
      'ce-vssschedulename': 'daily-cases',
      'ce-vssnamespace': 'default',
      'ce-vssschedulesource': 'static',
      'ce-vssexpression': '0 * * * *',
    },
  });

afterEach(() => makeAndSave.mockReset());

describe('POST /api/jobs/daily-cases', () => {
  test('makes the missing days, proving them in the sandbox', async () => {
    store.current = new MemoryPuzzles();
    const res = await POST(dispatch());
    expect(res.status).toBe(200);
    expect(makeAndSave.mock.calls).toEqual([
      [todayUtc(), { run: 'sandbox-runner', signal: expect.any(AbortSignal) }],
      [addDays(todayUtc(), 1), { run: 'sandbox-runner', signal: expect.any(AbortSignal) }],
    ]);
  });

  test('a request that is not a schedule dispatch is a 400 and makes nothing', async () => {
    store.current = new MemoryPuzzles();
    const res = await POST(new Request('http://x/api/jobs/daily-cases', { method: 'POST' }));
    expect(res.status).toBe(400);
    expect(makeAndSave).not.toHaveBeenCalled();
  });

  test('a failed day fails the run, so it shows in the schedule history', async () => {
    store.current = new MemoryPuzzles();
    makeAndSave.mockRejectedValueOnce(new Error('no good puzzle after 3 drafts'));
    await expect(POST(dispatch())).rejects.toThrow(`daily cases failed: ${todayUtc()}`);
  });
});
