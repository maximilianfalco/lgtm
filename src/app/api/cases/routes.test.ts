import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { log } from '@/log/log';
import { POST as open } from './[date]/open/route';
import { POST as result } from './[date]/result/route';
import { GET as stats } from './[date]/stats/route';

const date = '2026-12-02';
const params = (d = date) => ({ params: Promise.resolve({ date: d }) });
const post = (body: unknown) => new Request('http://x', { method: 'POST', body: JSON.stringify(body) });

beforeEach(() => {
  vi.stubEnv('LGTM_DATA_DIR', mkdtempSync(join(tmpdir(), 'lgtm-board-')));
  vi.stubEnv('LGTM_SECRET', 'route-test-secret');
  vi.stubEnv('DATABASE_URL', '');
  vi.useFakeTimers({ now: Date.parse(`${date}T12:00:00Z`) });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function play(seconds: number, tries = 1) {
  const { token } = await (await open(new Request('http://x', { method: 'POST' }), params())).json();
  vi.advanceTimersByTime(seconds * 1000);
  return { token, res: await result(post({ token, tries, leadsUsed: 0, status: 'solved' }), params()) };
}

describe('case routes', () => {
  test('open, then result, then stats for the same player', async () => {
    for (let i = 1; i <= 10; i++) await play(20);
    const { token, res } = await play(10);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ timeMs: 10_000, board: { status: 'ok', solvers: 11, percentile: 100 } });

    const mine = await stats(new Request('http://x', { headers: { 'x-lgtm-token': token } }), params());
    expect(await mine.json()).toMatchObject({ status: 'ok', percentile: 100 });
  });

  test('stats without a token have no percentile, and too few solvers say so', async () => {
    await play(30);
    const res = await stats(new Request('http://x'), params());
    expect(await res.json()).toEqual({
      status: 'too-few',
      solvers: 1,
      standings: [{ rank: 1, name: expect.stringMatching(/^Anonymous /), timeMs: 30_000, tries: 1, you: false }],
    });
  });

  test('errors come back with their status code', async () => {
    expect((await open(new Request('http://x', { method: 'POST' }), params('2026-11-01'))).status).toBe(400);
    expect((await result(post({ token: 'nope', tries: 1, leadsUsed: 0, status: 'solved' }), params())).status).toBe(401);
    expect((await result(new Request('http://x', { method: 'POST', body: '{oops' }), params())).status).toBe(401);
    const { token } = await play(5);
    expect((await result(post({ token, tries: 1, leadsUsed: 0, status: 'solved' }), params())).status).toBe(409);
  });

  test('logs each open and result with its outcome, and never the token', async () => {
    const info = vi.spyOn(log, 'info');
    const warn = vi.spyOn(log, 'warn');
    const { token } = await play(7);
    await result(post({ token, tries: 1, leadsUsed: 0, status: 'solved' }), params());

    expect(info).toHaveBeenCalledWith({ date, route: 'open' }, 'case opened');
    expect(info).toHaveBeenCalledWith({ date, route: 'result', timeMs: 7000, tries: 1, solved: true }, 'result recorded');
    expect(warn).toHaveBeenCalledWith({ date, route: 'result', status: 409, error: 'already sent' }, 'result rejected');
    expect(JSON.stringify([...info.mock.calls, ...warn.mock.calls])).not.toContain(token);
  });
});
