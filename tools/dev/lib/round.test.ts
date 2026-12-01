import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { POST as open } from '@/app/api/cases/[date]/open/route';
import { POST as result } from '@/app/api/cases/[date]/result/route';
import { GET as stats } from '@/app/api/cases/[date]/stats/route';
import { playRound } from './round';

const today = '2026-12-02';

const routes: typeof fetch = async (input, init) => {
  const request = new Request(input, init);
  const [, date, action] = new URL(request.url).pathname.match(/^\/api\/cases\/([^/]+)\/(\w+)$/) ?? [];
  const params = { params: Promise.resolve({ date: date! }) };
  if (action === 'open') return open(request, params);
  if (action === 'result') return result(request, params);
  if (action === 'stats') return stats(request, params);
  return new Response('not found', { status: 404 });
};

beforeEach(() => {
  vi.stubEnv('LGTM_DATA_DIR', mkdtempSync(join(tmpdir(), 'lgtm-round-')));
  vi.stubEnv('LGTM_SECRET', 'round-test-secret');
  vi.stubEnv('DATABASE_URL', '');
  vi.useFakeTimers({ now: Date.parse(`${today}T12:00:00Z`), toFake: ['Date'] });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('playRound', () => {
  test('passes every step against the real routes', async () => {
    const round = await playRound({ fetch: routes, base: 'http://x', today, solvers: 0 });
    expect(round.steps.map(step => [step.name, step.got, step.pass])).toStrictEqual([
      ['open today', 200, true],
      ['send result', 200, true],
      ['send it again', 409, true],
      ['stats with token', 200, true],
      ['open yesterday', 400, true],
      ['bad token', 401, true],
    ]);
    expect(round.code).toBe(0);
  });

  test('seeds solvers first, so the board shows a percentile', async () => {
    const round = await playRound({ fetch: routes, base: 'http://x', today, solvers: 10 });
    expect(round.steps.find(step => step.name === 'stats with token')?.body).toMatchObject({
      status: 'ok',
      solvers: 11,
    });
  });

  test('fails the round when a step gets the wrong status', async () => {
    const broken: typeof fetch = async (input, init) => {
      const res = await routes(input, init);
      return new Request(input, init).url.endsWith('/open') ? new Response('{}', { status: 500 }) : res;
    };
    const round = await playRound({ fetch: broken, base: 'http://x', today, solvers: 0 });
    expect(round.code).toBe(1);
    expect(round.steps[0]).toMatchObject({ name: 'open today', want: 200, got: 500, pass: false });
  });
});
