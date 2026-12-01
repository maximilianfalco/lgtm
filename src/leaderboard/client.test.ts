import { afterEach, describe, expect, test, vi } from 'vitest';
import { guess, newGame, openCase } from '@/game/game';
import { emptySave, recordGame, saveToken } from '@/storage/save';
import { percentileText, resultBody } from './client';

const solved = guess(openCase(newGame(), 0), { line: 1, reason: 'bug' }, { line: 1, reason: 'bug' }, 5000);
const ok = { status: 'ok' as const, solvers: 12, medianMs: 1, firstTryRate: 1, buckets: [], standings: [] };

describe('resultBody', () => {
  test('sends the token and how the case ended, never a time', () => {
    expect(resultBody('abc', { ...solved, leadsUsed: 2 })).toEqual({ token: 'abc', tries: 1, leadsUsed: 2, status: 'solved' });
    expect(resultBody('abc', solved, 'falco')).toEqual({ token: 'abc', tries: 1, leadsUsed: 0, status: 'solved', owner: 'falco' });
  });
});

describe('percentileText', () => {
  test('a solved case with a percentile says how much faster', () => {
    expect(percentileText({ ...ok, percentile: 82 }, true)).toBe('Faster than 82% today');
  });

  test('a miss is not ranked', () => {
    expect(percentileText({ ...ok, percentile: null }, false)).toBe('Not ranked today');
  });

  test('too few solvers says so for a solve', () => {
    expect(percentileText({ status: 'too-few', solvers: 3, standings: [] }, true)).toBe('Not enough solvers yet');
  });

  test('an unavailable board or a solve with no percentile is not ranked', () => {
    expect(percentileText({ status: 'unavailable' }, true)).toBe('Not ranked today');
    expect(percentileText({ ...ok, percentile: null }, true)).toBe('Not ranked today');
  });
});

describe('account switches', () => {
  const date = '2026-12-02';
  afterEach(() => vi.unstubAllGlobals());

  async function withFetch(handle: (url: string) => Promise<Response>) {
    vi.resetModules();
    const urls: string[] = [];
    vi.stubGlobal('fetch', (url: string) => (urls.push(url), handle(url)));
    return { urls, board: await import('./client'), store: await import('@/storage/useSave') };
  }

  test('forgetBoards drops plain board reads still in flight, so a pre-claim read cannot stick', async () => {
    let answer!: (res: Response) => void;
    const { urls, board } = await withFetch(() => new Promise<Response>(resolve => (answer = resolve)));
    void board.fetchPercentile(date);
    board.forgetBoards();
    answer(Response.json({ status: 'too-few', solvers: 1, standings: [] }));
    void board.fetchPercentile(date);
    expect(urls).toHaveLength(2);
  });

  test('the board is asked for again when the account or token on the device changes', async () => {
    const { urls, board, store } = await withFetch(async () => Response.json({ status: 'too-few', solvers: 1, standings: [] }));
    await board.fetchPercentile(date);
    await board.fetchPercentile(date);
    expect(urls).toHaveLength(1);
    store.updateSave(save => ({ ...save, owner: 'falco' }));
    await board.fetchPercentile(date);
    store.updateSave(save => saveToken(save, date, 'tok'));
    await board.fetchPercentile(date);
    expect(urls).toHaveLength(3);
  });

  test('an open reply that lands after the device switched accounts does not give its token to the new account', async () => {
    let answer!: (res: Response) => void;
    const { store, board } = await withFetch(() => new Promise<Response>(resolve => (answer = resolve)));
    store.updateSave(() => ({ ...emptySave(), owner: 'alice' }));
    const opening = board.openRound(date);
    store.updateSave(() => ({ ...emptySave(), owner: 'bob' }));
    answer(Response.json({ token: 'alice-token' }));
    await opening;
    expect(store.currentSave().ranked).toEqual({});
  });

  test("a token refused because the account already has a time today stays unsent, so the account's real token wins the merge", async () => {
    const { store, board } = await withFetch(async url =>
      url.endsWith('/result') ? Response.json({ error: 'you already have a time today' }, { status: 409 }) : Response.json({ status: 'too-few', solvers: 1, standings: [] }),
    );
    store.updateSave(() => saveToken(emptySave(), date, 'second-device'));
    board.reportResult(date, solved);
    await board.fetchPercentile(date);
    expect(store.currentSave().ranked[date]).toEqual({ token: 'second-device', sent: false });
  });

  test('the board fetched after a result uses the token that sent it, even if the device switched accounts', async () => {
    const headers: (string | null)[] = [];
    let answer!: (res: Response) => void;
    vi.resetModules();
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
      if (url.endsWith('/result')) return new Promise<Response>(resolve => (answer = resolve));
      headers.push(new Headers(init?.headers).get('x-lgtm-token'));
      return Promise.resolve(Response.json({ status: 'too-few', solvers: 1, standings: [] }));
    });
    const board = await import('./client');
    const store = await import('@/storage/useSave');
    store.updateSave(() => ({ ...saveToken(emptySave(), date, 'alice-token'), owner: 'alice' }));
    board.reportResult(date, solved);
    store.updateSave(() => ({ ...saveToken(emptySave(), date, 'bob-token'), owner: 'bob' }));
    answer(Response.json({ timeMs: 1 }));
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(headers).toEqual(['alice-token']);
  });

  test('an anonymous open that lands after a login keeps its token, since the login took the game in', async () => {
    let answer!: (res: Response) => void;
    const { store, board } = await withFetch(() => new Promise<Response>(resolve => (answer = resolve)));
    const playing = openCase(newGame(), 0);
    store.updateSave(() => recordGame(emptySave(), { date, language: 'typescript', kind: 'daily' }, playing));
    const opening = board.openRound(date);
    store.updateSave(save => ({ ...save, owner: 'falco', login: 'l1' }));
    answer(Response.json({ token: 'anon-token' }));
    await opening;
    expect(store.currentSave().ranked[date]).toEqual({ token: 'anon-token', sent: false });
  });

  test("an anonymous open that lands after the device was cleared for another account adds nothing", async () => {
    let answer!: (res: Response) => void;
    const { store, board } = await withFetch(() => new Promise<Response>(resolve => (answer = resolve)));
    store.updateSave(() => recordGame(emptySave(), { date, language: 'typescript', kind: 'daily' }, openCase(newGame(), 0)));
    const opening = board.openRound(date);
    store.updateSave(() => ({ ...emptySave(), owner: 'bob' }));
    answer(Response.json({ token: 'anon-token' }));
    await opening;
    expect(store.currentSave().ranked).toEqual({});
  });

  test("a result reply that lands after the device switched accounts leaves the new account's token unsent", async () => {
    let answer!: (res: Response) => void;
    const { store, board } = await withFetch(url =>
      url.endsWith('/result') ? new Promise<Response>(resolve => (answer = resolve)) : Promise.resolve(Response.json({ status: 'unavailable' }, { status: 503 })),
    );
    store.updateSave(() => saveToken(emptySave(), date, 'alice'));
    board.reportResult(date, solved);
    store.updateSave(() => ({ ...saveToken(emptySave(), date, 'bob'), owner: 'bob' }));
    answer(Response.json({ timeMs: 1 }));
    await board.fetchPercentile(date);
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(store.currentSave().ranked[date]).toEqual({ token: 'bob', sent: false });
  });
});
