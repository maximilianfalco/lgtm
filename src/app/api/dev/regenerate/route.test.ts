import { afterEach, describe, expect, test, vi } from 'vitest';
import { todayUtc } from '@/puzzle/today';
import { POST } from './route';

const makeAndSave = vi.hoisted(() => vi.fn());
vi.mock('../../../../../scripts/make-puzzle/save', () => ({ makeAndSave }));

afterEach(() => {
  vi.unstubAllEnvs();
  makeAndSave.mockReset();
});

describe('POST /api/dev/regenerate', () => {
  test('is a 404 outside development, and never calls the model', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const res = await POST();
    expect(res.status).toBe(404);
    expect(makeAndSave).not.toHaveBeenCalled();
  });

  test("in development, replaces today's case and says which one it wrote", async () => {
    vi.stubEnv('NODE_ENV', 'development');
    makeAndSave.mockResolvedValue({ number: 43, title: 'Fix the cache key', date: todayUtc() });
    const res = await POST();
    expect(makeAndSave).toHaveBeenCalledWith(todayUtc(), { replace: true });
    expect(await res.json()).toEqual({ number: 43, title: 'Fix the cache key', date: todayUtc() });
  });

  test('a failed draft is a 500 with the reason', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    makeAndSave.mockRejectedValue(new Error('no good puzzle after 3 drafts'));
    const res = await POST();
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'no good puzzle after 3 drafts' });
  });
});
