import { describe, expect, test } from 'vitest';
import { caseStats, openCase, submitResult } from './server';
import { MemoryStore } from './store';
import { signToken } from './token';

const date = '2026-12-02';
const noon = Date.parse(`${date}T12:00:00Z`);
const secret = 'test-secret';
const deps = (now = noon, store = new MemoryStore()) => ({ store, secret, now });

async function open(store: MemoryStore, at = noon) {
  const opened = openCase(date, deps(at, store));
  if (!opened.ok) throw new Error(opened.error);
  return opened.token;
}

const solved = { tries: 1, leadsUsed: 0, status: 'solved' };

describe('openCase', () => {
  test('only today has a case to open', () => {
    expect(openCase(date, deps())).toMatchObject({ ok: true });
    expect(openCase('2026-12-01', deps())).toEqual({ ok: false, status: 400, error: 'not today' });
    expect(openCase('nope', deps())).toEqual({ ok: false, status: 400, error: 'not today' });
  });
});

describe('submitResult', () => {
  test('the server times the case itself, from opening to now plus lead costs', async () => {
    const store = new MemoryStore();
    const token = await open(store);
    const result = await submitResult(date, { token, ...solved, leadsUsed: 2 }, deps(noon + 60_000, store));
    expect(result).toMatchObject({ ok: true, timeMs: 90_000 });
    expect(Object.values(await store.list(date))).toEqual([{ timeMs: 90_000, tries: 1, solved: true }]);
  });

  test('a token can be used once', async () => {
    const store = new MemoryStore();
    const token = await open(store);
    await submitResult(date, { token, ...solved }, deps(noon + 5000, store));
    expect(await submitResult(date, { token, ...solved }, deps(noon + 6000, store))).toEqual({
      ok: false,
      status: 409,
      error: 'already sent',
    });
  });

  test('bad, foreign and stale tokens are rejected', async () => {
    const store = new MemoryStore();
    const forged = signToken({ date, openedAt: noon, id: 'x' }, 'wrong');
    const otherDay = signToken({ date: '2026-12-01', openedAt: noon, id: 'y' }, secret);
    const stale = signToken({ date, openedAt: noon - 7 * 3_600_000, id: 'z' }, secret);
    const later = deps(noon + 1000, store);
    expect(await submitResult(date, { token: forged, ...solved }, later)).toMatchObject({ status: 401 });
    expect(await submitResult(date, { token: otherDay, ...solved }, later)).toMatchObject({ status: 401 });
    expect(await submitResult(date, { token: stale, ...solved }, later)).toMatchObject({ status: 401 });
  });

  test('impossible results are rejected', async () => {
    const store = new MemoryStore();
    const token = await open(store);
    const later = deps(noon + 1000, store);
    for (const game of [
      { tries: 4, leadsUsed: 0, status: 'solved' },
      { tries: 1, leadsUsed: 3, status: 'solved' },
      { tries: 0, leadsUsed: 0, status: 'solved' },
      { tries: 2, leadsUsed: 0, status: 'missed' },
      { tries: 1, leadsUsed: 0, status: 'playing' },
      { tries: 1.5, leadsUsed: 0, status: 'solved' },
    ]) {
      expect(await submitResult(date, { token, ...game }, later)).toMatchObject({ status: 400 });
    }
    expect(await store.list(date)).toEqual({});
  });
});

describe('caseStats', () => {
  test('with your token you get your own percentile', async () => {
    const store = new MemoryStore();
    for (let i = 1; i <= 10; i++) await store.add(date, `other-${i}`, { timeMs: i * 20_000, tries: 1, solved: true });
    const token = await open(store);
    await submitResult(date, { token, ...solved }, deps(noon + 50_000, store));
    expect(await caseStats(date, token, deps(noon, store))).toMatchObject({ status: 'ok', solvers: 11, percentile: 80 });
    expect(await caseStats(date, null, deps(noon, store))).toMatchObject({ status: 'ok', percentile: null });
  });

  test('a token from another case does not count as yours', async () => {
    const store = new MemoryStore();
    for (let i = 1; i <= 10; i++) await store.add(date, `other-${i}`, { timeMs: i * 20_000, tries: 1, solved: true });
    const foreign = signToken({ date: '2026-12-01', openedAt: noon, id: 'other-1' }, secret);
    expect(await caseStats(date, foreign, deps(noon, store))).toMatchObject({ percentile: null });
  });
});
