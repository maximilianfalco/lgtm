import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { emptySave, saveToken } from '@/storage/save';

type Call = { url: string; init?: RequestInit; reply: (body: unknown, status?: number) => void; raw: (res: Response) => void };
let calls: Call[];

beforeEach(() => {
  vi.resetModules();
  calls = [];
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) =>
    new Promise<Response>((resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(init.signal!.reason));
      calls.push({ url, init, raw: resolve, reply: (body, status = 200) => resolve(Response.json(body, { status })) });
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const settle = () => new Promise(resolve => setTimeout(resolve, 0));

async function loggedIn() {
  const client = await import('./client');
  const store = await import('@/storage/useSave');
  const entering = client.enter('login', 'falco', 'correct horse');
  await settle();
  calls[0].reply({ username: 'falco' });
  await settle();
  const account = saveToken(emptySave(), '2026-12-01', 'account');
  calls[1].reply({ save: account });
  expect(await entering).toBeNull();
  return { client, store, account };
}

describe('leave', () => {
  test('says a logout is in flight until it finishes, so nothing can close the account modal meanwhile', async () => {
    const { client, store } = await loggedIn();
    expect(client.loggingOut()).toBe(false);
    const leaving = client.leave();
    expect(client.loggingOut()).toBe(true);
    await settle();
    calls[2].reply({ save: store.currentSave() });
    await settle();
    calls[3].reply(null);
    await leaving;
    expect(client.loggingOut()).toBe(false);
  });

  test('sends the last change before logging out, then clears the device', async () => {
    const { client, store } = await loggedIn();
    store.updateSave(save => saveToken(save, '2026-12-02', 'late'));
    const leaving = client.leave();
    await settle();
    expect(calls[2].url).toBe('/api/account/progress');
    expect(JSON.parse(calls[2].init!.body as string).save.ranked['2026-12-02']).toEqual({ token: 'late', sent: false });
    calls[2].reply({ save: store.currentSave() });
    await settle();
    expect(calls[3].url).toBe('/api/account/logout');
    calls[3].reply(null);
    expect(await leaving).toBeNull();
    expect(client.currentAccount()).toEqual({ status: 'out' });
    expect(store.currentSave().ranked).toEqual({});
  });

  test('a failed logout keeps you logged in and keeps your progress', async () => {
    const { client, store } = await loggedIn();
    const before = store.currentSave();
    const leaving = client.leave();
    await settle();
    calls[2].reply({ save: before });
    await settle();
    calls[3].reply({ error: 'down' }, 500);
    await settle();
    expect(calls[4].url).toBe('/api/account');
    calls[4].reply({ username: 'falco' });
    await settle();
    calls[5]?.reply({ save: before });
    expect(await leaving).toBe('Could not log out. Try again.');
    expect(client.currentAccount()).toEqual({ status: 'in', username: 'falco' });
    expect(store.currentSave()).toEqual(before);
  });

  test('a logout whose reply is lost after the server ended the session still logs out', async () => {
    const { client, store } = await loggedIn();
    const leaving = client.leave();
    await settle();
    calls[2].reply({ save: store.currentSave() });
    await settle();
    calls[3].raw(Response.error());
    await settle();
    expect(calls[4].url).toBe('/api/account');
    calls[4].reply({ username: null });
    expect(await leaving).toBeNull();
    expect(client.currentAccount()).toEqual({ status: 'out' });
    expect(store.currentSave().ranked).toEqual({});
  });

  test('when the last change cannot be sent, it does not log out or clear anything', async () => {
    const { client, store } = await loggedIn();
    store.updateSave(save => saveToken(save, '2026-12-02', 'late'));
    const leaving = client.leave();
    await settle();
    calls[2].reply({ error: 'down' }, 500);
    await settle();
    expect(calls[3].url).toBe('/api/account');
    calls[3].reply({ username: 'falco' });
    expect(await leaving).toBe('Could not save your progress, so you are still logged in. Try again.');
    expect(calls.map(c => c.url)).not.toContain('/api/account/logout');
    expect(store.currentSave().ranked['2026-12-02']).toEqual({ token: 'late', sent: false });
  });
});

describe('unclear login replies', () => {
  test('a login whose reply is lost after the server logged you in still logs you in', async () => {
    const client = await import('./client');
    const entering = client.enter('login', 'falco', 'correct horse');
    await settle();
    calls[0].raw(new Response('cut off', { status: 200 }));
    await settle();
    expect(calls[1].url).toBe('/api/account');
    calls[1].reply({ username: 'falco' });
    await settle();
    expect(calls[2].url).toBe('/api/account/progress');
    calls[2].reply({ save: emptySave() });
    expect(await entering).toBeNull();
    expect(client.currentAccount()).toEqual({ status: 'in', username: 'falco' });
  });

  test('a recovered login gets a fresh login mark, like any other login', async () => {
    const client = await import('./client');
    const store = await import('@/storage/useSave');
    store.updateSave(save => ({ ...save, owner: 'falco', login: 'old' }));
    const entering = client.enter('login', 'falco', 'correct horse');
    await settle();
    calls[0].raw(new Response('cut off', { status: 200 }));
    await settle();
    calls[1].reply({ username: 'falco' });
    await settle();
    calls[2].reply({ save: emptySave() });
    expect(await entering).toBeNull();
    expect(store.currentSave().login).toEqual(expect.any(String));
    expect(store.currentSave().login).not.toBe('old');
  });

  test('a login that never reached the server asks who is in and stays logged out', async () => {
    const client = await import('./client');
    const entering = client.enter('signup', 'falco', 'correct horse');
    await settle();
    calls[0].raw(Response.error());
    await settle();
    expect(calls[1].url).toBe('/api/account');
    calls[1].reply({ username: null });
    expect(await entering).toBe('Something went wrong. Try again.');
    expect(client.currentAccount()).toEqual({ status: 'out' });
  });

  test('an account check from before the login does not answer for a login whose reply was lost', async () => {
    const client = await import('./client');
    const first = client.loadAccount();
    const entering = client.enter('login', 'falco', 'correct horse');
    await settle();
    calls[1].raw(new Response('cut off', { status: 200 }));
    await settle();
    calls[0].reply({ username: null });
    await first;
    await settle();
    expect(calls[2].url).toBe('/api/account');
    calls[2].reply({ username: 'falco' });
    await settle();
    calls[3].reply({ save: emptySave() });
    expect(await entering).toBeNull();
    expect(client.currentAccount()).toEqual({ status: 'in', username: 'falco' });
  });

  test('a wrong password is shown without asking the server who is in', async () => {
    const client = await import('./client');
    const entering = client.enter('login', 'falco', 'wrong');
    await settle();
    calls[0].reply({ error: 'Wrong username or password.' }, 401);
    expect(await entering).toBe('Wrong username or password.');
    expect(calls).toHaveLength(1);
  });
});

describe('one account per device', () => {
  test('a sync reply is dropped when the device moved to another account meanwhile', async () => {
    const { client, store, account } = await loggedIn();
    const syncing = client.sync();
    await settle();
    store.updateSave(() => ({ ...emptySave(), owner: 'bob' }));
    calls[2].reply({ save: account });
    expect(await syncing).toBe(false);
    expect(store.currentSave()).toEqual({ ...emptySave(), owner: 'bob' });
  });

  test('a 401 for an account the device already left does not log out or clear the new account', async () => {
    const { client, store } = await loggedIn();
    const syncing = client.sync();
    await settle();
    store.updateSave(() => ({ ...emptySave(), owner: 'bob' }));
    calls[2].reply({ error: 'not logged in' }, 401);
    expect(await syncing).toBe(false);
    expect(client.currentAccount()).toEqual({ status: 'in', username: 'falco' });
    expect(store.currentSave()).toEqual({ ...emptySave(), owner: 'bob' });
  });

  test('when the last sync and the account check both fail, it stays logged in and keeps the progress', async () => {
    const { client, store } = await loggedIn();
    store.updateSave(save => saveToken(save, '2026-12-02', 'late'));
    const leaving = client.leave();
    await settle();
    calls[2].reply({ error: 'down' }, 503);
    await settle();
    calls[3].reply({ error: 'down' }, 503);
    expect(await leaving).toBe('Could not save your progress, so you are still logged in. Try again.');
    expect(calls.map(c => c.url)).not.toContain('/api/account/logout');
    expect(store.currentSave().ranked['2026-12-02']).toEqual({ token: 'late', sent: false });
  });

  test("a logout that finishes after another tab logged in as someone else leaves that account's save alone", async () => {
    const { client, store, account } = await loggedIn();
    const leaving = client.leave();
    await settle();
    calls[2].reply({ save: account });
    await settle();
    store.updateSave(() => ({ ...saveToken(emptySave(), '2026-12-02', 'bob-token'), owner: 'bob' }));
    calls[3].reply(null);
    expect(await leaving).toBeNull();
    expect(store.currentSave()).toEqual({ ...saveToken(emptySave(), '2026-12-02', 'bob-token'), owner: 'bob' });
  });

  test('a login in another tab during the last sync stops this logout, so the newer session is not revoked', async () => {
    const { client, store, account } = await loggedIn();
    const leaving = client.leave();
    await settle();
    store.updateSave(save => ({ ...saveToken(save, '2026-12-02', 'new-tab'), login: 'other-tab' }));
    calls[2].reply({ save: account });
    expect(await leaving).toBe('You logged in again in another tab, so you are still logged in.');
    expect(calls.map(c => c.url)).not.toContain('/api/account/logout');
    expect(store.currentSave().ranked['2026-12-02']).toEqual({ token: 'new-tab', sent: false });
  });

  test('logging out keeps syncing until the account has every token, then clears', async () => {
    const { client, store, account } = await loggedIn();
    store.updateSave(save => saveToken(saveToken(save, '2026-10-01', 'a'), '2026-10-02', 'b'));
    const leaving = client.leave();
    await settle();
    calls[2].reply({ save: saveToken(account, '2026-10-01', 'a') });
    await settle();
    expect(calls[3].url).toBe('/api/account/progress');
    calls[3].reply({ save: saveToken(saveToken(account, '2026-10-01', 'a'), '2026-10-02', 'b') });
    await settle();
    expect(calls[4].url).toBe('/api/account/logout');
    calls[4].reply(null);
    expect(await leaving).toBeNull();
  });

  test('logging out when the session already ended still clears the device', async () => {
    const { client, store } = await loggedIn();
    store.updateSave(save => saveToken(save, '2026-12-02', 'late'));
    const leaving = client.leave();
    await settle();
    calls[2].reply({ error: 'not logged in' }, 401);
    await settle();
    calls[3].reply({ username: null });
    await settle();
    calls[4]?.reply(null);
    expect(await leaving).toBeNull();
    expect(client.currentAccount()).toEqual({ status: 'out' });
    expect(store.currentSave()).toEqual(emptySave());
  });

  test('a 401 asks the server who is logged in instead of clearing the device, so a fresh login under the same name survives', async () => {
    const { client, store } = await loggedIn();
    const syncing = client.sync();
    await settle();
    calls[2].reply({ error: 'not logged in' }, 401);
    expect(await syncing).toBe(false);
    await settle();
    expect(calls[3].url).toBe('/api/account');
    calls[3].reply({ username: 'falco' });
    await settle();
    expect(client.currentAccount()).toEqual({ status: 'in', username: 'falco' });
    expect(store.currentSave().owner).toBe('falco');
  });

  test("when the server says the save is another account's, the device asks who is logged in now", async () => {
    const { client } = await loggedIn();
    const syncing = client.sync();
    await settle();
    calls[2].reply({ error: 'save belongs to another account' }, 403);
    expect(await syncing).toBe(false);
    await settle();
    expect(calls[3].url).toBe('/api/account');
  });

  test("a 403 during the first account check's sync starts a fresh check", async () => {
    const client = await import('./client');
    const store = await import('@/storage/useSave');
    store.updateSave(() => ({ ...emptySave(), owner: 'falco' }));
    const loading = client.loadAccount();
    await settle();
    calls[0].reply({ username: 'falco' });
    await loading;
    await settle();
    calls[1].reply({ error: 'save belongs to another account' }, 403);
    await settle();
    expect(calls[2].url).toBe('/api/account');
  });

  test("a login reply that comes back after another login does not take over that account's save", async () => {
    const client = await import('./client');
    const store = await import('@/storage/useSave');
    const alice = client.enter('login', 'alice', 'correct horse');
    const bob = client.enter('login', 'bob', 'correct horse');
    await settle();
    calls[1].reply({ username: 'bob' });
    await settle();
    calls[2].reply({ save: emptySave() });
    await bob;
    store.updateSave(save => saveToken(save, '2026-12-02', 'bob-game'));
    calls[0].reply({ username: 'alice' });
    expect(await alice).toBeNull();
    expect(store.currentSave().owner).toBe('bob');
    expect(store.currentSave().ranked['2026-12-02']).toEqual({ token: 'bob-game', sent: false });
    await settle();
    expect(calls[3].url).toBe('/api/account');
  });

  test("logging in as someone else starts from their account, not the last account's progress", async () => {
    const { client } = await loggedIn();
    const entering = client.enter('login', 'bob', 'correct horse');
    await settle();
    calls[2].reply({ username: 'bob' });
    await settle();
    const sent = JSON.parse(calls[3].init!.body as string).save;
    expect(sent.ranked).toEqual({});
    expect(sent.owner).toBe('bob');
    calls[3].reply({ save: emptySave() });
    expect(await entering).toBeNull();
  });

  test('a logged out tab that sees another tab log in asks the server who it is now', async () => {
    vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {} });
    const client = await import('./client');
    const store = await import('@/storage/useSave');
    client.startAccount();
    await settle();
    calls[0].reply({ username: null });
    await settle();
    expect(client.currentAccount()).toEqual({ status: 'out' });
    store.updateSave(() => ({ ...emptySave(), owner: 'falco' }));
    await settle();
    expect(calls[1]?.url).toBe('/api/account');
  });

  test('an account check that comes back after another tab logged in leaves that login alone and checks again', async () => {
    const client = await import('./client');
    const store = await import('@/storage/useSave');
    const loading = client.loadAccount();
    await settle();
    store.updateSave(() => ({ ...saveToken(emptySave(), '2026-12-02', 'bob-token'), owner: 'bob' }));
    calls[0].reply({ username: null });
    await loading;
    await settle();
    expect(store.currentSave().owner).toBe('bob');
    expect(calls[1]?.url).toBe('/api/account');
  });

  test('a late nobody reply does not clear a login another tab just made under the same name', async () => {
    const { client, store } = await loggedIn();
    const loading = client.loadAccount();
    await settle();
    store.updateSave(save => ({ ...saveToken(save, '2026-12-02', 'after-relogin'), login: 'other-tab' }));
    calls[2].reply({ username: null });
    await loading;
    await settle();
    expect(store.currentSave().ranked['2026-12-02']).toEqual({ token: 'after-relogin', sent: false });
    expect(calls[3]?.url).toBe('/api/account');
  });

  test("an expired session clears the account's progress from the device", async () => {
    const { client, store } = await loggedIn();
    const loading = client.loadAccount();
    await settle();
    calls[2].reply({ username: null });
    await loading;
    expect(client.currentAccount()).toEqual({ status: 'out' });
    expect(store.currentSave()).toEqual(emptySave());
  });

  test('an account check from before logging in is ignored when it comes back late', async () => {
    const client = await import('./client');
    const loading = client.loadAccount();
    const entering = client.enter('login', 'falco', 'correct horse');
    await settle();
    calls[1].reply({ username: 'falco' });
    await settle();
    calls[2].reply({ save: emptySave() });
    await entering;
    calls[0].reply({ username: null });
    await loading;
    expect(client.currentAccount()).toEqual({ status: 'in', username: 'falco' });
  });
});

describe('leaderboard', () => {
  test('a board read during the sync after login is fetched again once the sync named the times', async () => {
    const client = await import('./client');
    const board = await import('@/leaderboard/client');
    const entering = client.enter('login', 'falco', 'correct horse');
    await settle();
    calls[0].reply({ username: 'falco' });
    await settle();
    const during = board.fetchPercentile('2026-12-02');
    await settle();
    const stats = calls.find(c => c.url.endsWith('/stats'))!;
    stats.reply({ status: 'too-few', solvers: 1, standings: [] });
    await during;
    calls.find(c => c.url === '/api/account/progress')!.reply({ save: emptySave() });
    await entering;
    const before = calls.length;
    void board.fetchPercentile('2026-12-02');
    await settle();
    expect(calls.slice(before).map(c => c.url)).toEqual(['/api/cases/2026-12-02/stats']);
  });

  test('a board read before a late result is fetched again once a later sync names that result', async () => {
    const { client, store, account } = await loggedIn();
    const board = await import('@/leaderboard/client');
    const early = board.fetchPercentile('2026-12-01');
    await settle();
    calls.at(-1)!.reply({ status: 'too-few', solvers: 0, standings: [] });
    await early;
    store.updateSave(save => ({ ...save, ranked: { '2026-12-01': { token: 'account', sent: true } } }));
    const syncing = client.sync();
    await settle();
    const progress = calls.at(-1)!;
    expect(progress.url).toBe('/api/account/progress');
    progress.reply({ save: { ...account, ranked: { '2026-12-01': { token: 'account', sent: true } } } });
    expect(await syncing).toBe(true);
    const before = calls.length;
    void board.fetchPercentile('2026-12-01');
    await settle();
    expect(calls.slice(before).map(c => c.url)).toEqual(['/api/cases/2026-12-01/stats']);
  });
});

describe('other tabs', () => {
  test("a sync reply does not land on another account's save that another tab just stored", async () => {
    const stored = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value) },
      addEventListener: () => {},
      removeEventListener: () => {},
    });
    const { client, account } = await loggedIn();
    const syncing = client.sync();
    await settle();
    const bob = { ...saveToken(emptySave(), '2026-12-02', 'bob'), owner: 'bob', login: 'bob login' };
    stored.set('lgtm:save', JSON.stringify(bob));
    calls.at(-1)!.reply({ save: account });
    expect(await syncing).toBe(false);
    expect(JSON.parse(stored.get('lgtm:save')!)).toEqual(bob);
  });

  test("an old nobody answer does not clear another account's save that another tab just stored", async () => {
    const stored = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value) },
      addEventListener: () => {},
      removeEventListener: () => {},
    });
    const client = await import('./client');
    const checking = client.loadAccount();
    await settle();
    const bob = { ...saveToken(emptySave(), '2026-12-02', 'bob'), owner: 'bob', login: 'bob login' };
    stored.set('lgtm:save', JSON.stringify(bob));
    calls[0].reply({ username: null });
    expect(await checking).toBe('unknown');
    expect(JSON.parse(stored.get('lgtm:save')!)).toEqual(bob);
    await settle();
    expect(calls[1].url).toBe('/api/account');
    calls[1].reply({ username: 'bob' });
    await settle();
    calls[2].reply({ save: bob });
    await settle();
    expect(client.currentAccount()).toEqual({ status: 'in', username: 'bob' });
  });
});

describe('slow replies', () => {
  test('a reply whose body arrives after the device moved to another account is dropped', async () => {
    const { client, store, account } = await loggedIn();
    const syncing = client.sync();
    await settle();
    let send!: (text: string) => void;
    const body = new ReadableStream<Uint8Array>({
      start: controller =>
        void (send = text => {
          controller.enqueue(new TextEncoder().encode(text));
          controller.close();
        }),
    });
    calls[2].raw(new Response(body, { headers: { 'content-type': 'application/json' } }));
    await settle();
    store.updateSave(() => ({ ...emptySave(), owner: 'bob' }));
    send(JSON.stringify({ save: account }));
    expect(await syncing).toBe(false);
    expect(store.currentSave()).toEqual({ ...emptySave(), owner: 'bob' });
  });
});

describe('stalled requests', () => {
  test('a sync that never answers gives up after 15 seconds, so later syncs and logout are not stuck behind it', async () => {
    vi.useFakeTimers();
    const client = await import('./client');
    const entering = client.enter('login', 'falco', 'correct horse');
    await vi.advanceTimersByTimeAsync(0);
    calls[0].reply({ username: 'falco' });
    await vi.advanceTimersByTimeAsync(15_000);
    expect(await entering).toBeNull();
    const leaving = client.leave();
    await vi.advanceTimersByTimeAsync(15_000);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(await leaving).toBe('Could not save your progress, so you are still logged in. Try again.');
  });
});

describe('retries', () => {
  test('a failed account check tries again on its own', async () => {
    vi.useFakeTimers();
    const client = await import('./client');
    const loading = client.loadAccount();
    await vi.advanceTimersByTimeAsync(0);
    calls[0].reply({ error: 'down' }, 503);
    await loading;
    expect(client.currentAccount()).toEqual({ status: 'out' });
    await vi.advanceTimersByTimeAsync(5_000);
    expect(calls[1].url).toBe('/api/account');
    calls[1].reply({ username: 'falco' });
    await vi.advanceTimersByTimeAsync(0);
    expect(client.currentAccount()).toEqual({ status: 'in', username: 'falco' });
  });

  test('a failed sync tries again on its own, a bit later each time', async () => {
    vi.useFakeTimers();
    const client = await import('./client');
    const entering = client.enter('login', 'falco', 'correct horse');
    await vi.advanceTimersByTimeAsync(0);
    calls[0].reply({ username: 'falco' });
    await vi.advanceTimersByTimeAsync(0);
    calls[1].reply({ error: 'down' }, 503);
    expect(await entering).toBeNull();
    await vi.advanceTimersByTimeAsync(4_000);
    expect(calls).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(calls[2].url).toBe('/api/account/progress');
    calls[2].reply({ error: 'down' }, 503);
    await vi.advanceTimersByTimeAsync(9_000);
    expect(calls).toHaveLength(3);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(calls).toHaveLength(4);
  });
});
