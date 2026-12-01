import { describe, expect, test, vi } from 'vitest';
import { anonName } from './standings';
import { caseStats, claimTimes, openCase, submitResult } from './server';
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

describe('players', () => {
  const player = { id: 'user-1', username: 'falco' };

  test('a logged in result is stored under the player and lists with their name', async () => {
    const store = new MemoryStore();
    const token = await open(store);
    await submitResult(date, { token, ...solved }, { ...deps(noon + 5000, store), player });
    const stats = await caseStats(date, token, deps(noon, store));
    expect(stats.standings).toEqual([{ rank: 1, name: 'falco', timeMs: 5000, tries: 1, you: true }]);
  });

  test("a result from a save that belongs to another account is refused, and the player's slot stays free", async () => {
    const store = new MemoryStore();
    const token = await open(store);
    expect(await submitResult(date, { token, ...solved, owner: 'alice' }, { ...deps(noon + 5000, store), player })).toEqual({
      ok: false,
      status: 403,
      error: 'result belongs to another account',
    });
    const mine = await open(store);
    expect(await submitResult(date, { token: mine, ...solved, owner: 'falco' }, { ...deps(noon + 6000, store), player })).toMatchObject({ ok: true });
  });

  test('a player who opens the case again on another device cannot post a second time', async () => {
    const store = new MemoryStore();
    const [first, second] = [await open(store), await open(store)];
    await submitResult(date, { token: first, ...solved }, { ...deps(noon + 5000, store), player });
    expect(await submitResult(date, { token: second, ...solved }, { ...deps(noon + 3000, store), player })).toEqual({
      ok: false,
      status: 409,
      error: 'you already have a time today',
    });
  });

  test('anonymous times show an animal name, and standings show before there are enough solvers', async () => {
    const store = new MemoryStore();
    await store.add(date, 'anon-1', { timeMs: 4000, tries: 1, solved: true });
    const stats = await caseStats(date, null, deps(noon, store));
    expect(stats).toMatchObject({ status: 'too-few', standings: [{ rank: 1, name: anonName('anon-1'), you: false }] });
  });

  test('claimTimes gives the anonymous times behind good tokens to the player, skips bad ones, and says which token the player owns per day', async () => {
    const store = new MemoryStore();
    const token = await open(store);
    await submitResult(date, { token, ...solved }, deps(noon + 5000, store));
    const forged = signToken({ date, openedAt: noon, id: 'x' }, 'wrong');
    expect(await claimTimes(player, [token, forged, 'junk'], deps(noon, store))).toEqual({ [date]: token });
    expect((await caseStats(date, null, deps(noon, store))).standings[0].name).toBe('falco');
  });

  test('claimTimes does bounded work: repeats count once, at most 40 tokens, and one ownership lookup per day', async () => {
    const store = new MemoryStore();
    const token = await open(store);
    await submitResult(date, { token, ...solved }, deps(noon + 5000, store));
    const claim = vi.spyOn(store, 'claim');
    const owned = vi.spyOn(store, 'ownedId');
    const list = vi.spyOn(store, 'list');
    expect(await claimTimes(player, Array(1000).fill(token), deps(noon, store))).toEqual({ [date]: token });
    expect(claim).toHaveBeenCalledTimes(1);
    expect(owned).toHaveBeenCalledTimes(1);
    expect(list).not.toHaveBeenCalled();
    const many = Array.from({ length: 100 }, (_, i) => signToken({ date, openedAt: noon, id: `id-${i}` }, secret));
    claim.mockClear();
    await claimTimes(player, many, deps(noon, store));
    expect(claim).toHaveBeenCalledTimes(40);
  });

  test('when the player already owns a time for the day, claimTimes names that token, not the losing one', async () => {
    const store = new MemoryStore();
    const [won, lost] = [await open(store), await open(store)];
    await submitResult(date, { token: won, ...solved }, deps(noon + 5000, store));
    await submitResult(date, { token: lost, ...solved }, deps(noon + 6000, store));
    expect(await claimTimes(player, [won], deps(noon, store))).toEqual({ [date]: won });
    expect(await claimTimes(player, [lost, won], deps(noon, store))).toEqual({ [date]: won });
  });
});
