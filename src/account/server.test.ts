import { describe, expect, test } from 'vitest';
import { emptySave, markSent, parseSave, saveToken, updateSettings } from '@/storage/save';
import { currentUser, logIn, logOut, signUp, syncProgress } from './server';
import { MemoryAccounts } from './store';

const now = Date.parse('2026-12-02T12:00:00Z');
const deps = (accounts = new MemoryAccounts(), at = now) => ({ accounts, now: at });
const DAY = 86_400_000;

async function signedUp(accounts = new MemoryAccounts()) {
  const res = await signUp({ username: 'Falco', password: 'correct horse' }, deps(accounts));
  if (!res.ok) throw new Error(res.error);
  return { accounts, ...res };
}

describe('signUp', () => {
  test('makes the account and logs it in for 30 days', async () => {
    const { accounts, user, session } = await signedUp();
    expect(user).toEqual({ id: expect.any(String), username: 'falco' });
    expect(session.expiresAt).toEqual(new Date(now + 30 * DAY));
    expect(await currentUser(session.token, deps(accounts))).toEqual(user);
  });

  test('a taken name is a 409, whatever its case', async () => {
    const { accounts } = await signedUp();
    expect(await signUp({ username: 'FALCO', password: 'another one' }, deps(accounts))).toEqual({ ok: false, status: 409, error: 'That username is taken.' });
  });

  test('a bad name or short password is a 400', async () => {
    expect(await signUp({ username: 'a', password: 'correct horse' }, deps())).toMatchObject({ ok: false, status: 400 });
    expect(await signUp({ username: 'falco', password: 'short' }, deps())).toEqual({ ok: false, status: 400, error: 'Passwords need at least 8 characters.' });
    expect(await signUp(null, deps())).toMatchObject({ ok: false, status: 400 });
  });
});

describe('logIn', () => {
  test('the right password gives a new session, in any case of the name', async () => {
    const { accounts, user, session } = await signedUp();
    const res = await logIn({ username: 'FALCO', password: 'correct horse' }, deps(accounts));
    expect(res).toMatchObject({ ok: true, user });
    if (res.ok) expect(res.session.token).not.toBe(session.token);
  });

  test('a wrong password and an unknown name get the same 401', async () => {
    const { accounts } = await signedUp();
    const wrong = { ok: false, status: 401, error: 'Wrong username or password.' };
    expect(await logIn({ username: 'falco', password: 'wrong horse' }, deps(accounts))).toEqual(wrong);
    expect(await logIn({ username: 'nobody', password: 'correct horse' }, deps(accounts))).toEqual(wrong);
    expect(await logIn({}, deps(accounts))).toEqual(wrong);
    expect(await logIn({ username: 'falco', password: 'x'.repeat(10_000) }, deps(accounts))).toEqual(wrong);
  });
});

describe('sessions', () => {
  test('a session ends when it expires or on log out', async () => {
    const { accounts, session } = await signedUp();
    expect(await currentUser(session.token, deps(accounts, now + 31 * DAY))).toBeNull();
    await logOut(session.token, deps(accounts));
    expect(await currentUser(session.token, deps(accounts))).toBeNull();
  });

  test('no cookie or a made up one is nobody', async () => {
    const { accounts } = await signedUp();
    expect(await currentUser(undefined, deps(accounts))).toBeNull();
    expect(await currentUser('made-up', deps(accounts))).toBeNull();
  });

  test('the store keeps a hash of the token, never the token', async () => {
    const accounts = new MemoryAccounts();
    const { session } = await signedUp(accounts);
    expect(JSON.stringify(accounts)).not.toContain(session.token);
  });
});

describe('syncProgress', () => {
  const noClaims = async () => ({});

  test('merges the device save into the account and returns the result', async () => {
    const { accounts, user } = await signedUp();
    const first = await syncProgress(user, { save: saveToken(emptySave(), '2026-12-01', 'a') }, deps(accounts), noClaims);
    expect(first).toEqual({ ok: true, save: saveToken(emptySave(), '2026-12-01', 'a') });

    const second = await syncProgress(user, { save: updateSettings(saveToken(emptySave(), '2026-12-02', 'b'), { theme: 'dark' }) }, deps(accounts), noClaims);
    if (!second.ok) throw new Error(second.error);
    expect(Object.keys(second.save.ranked).sort()).toEqual(['2026-12-01', '2026-12-02']);
    expect(second.save.settings.theme).toBe('dark');
    expect((await accounts.progress(user.id))?.save).toEqual(second.save);
  });

  test('claims older tokens once, when the account first gets them', async () => {
    const { accounts, user } = await signedUp();
    const claimed: string[][] = [];
    const claim = async (tokens: string[]) => (claimed.push(tokens), {});
    const save = saveToken(emptySave(), '2026-11-20', 'a');
    await syncProgress(user, { save }, deps(accounts), claim);
    await syncProgress(user, { save: saveToken(save, '2026-11-21', 'b') }, deps(accounts), claim);
    expect(claimed).toEqual([['a'], ['b']]);
  });

  test("claims today's and yesterday's tokens on every sync, so a result that lands after the first sync still gets the name", async () => {
    const { accounts, user } = await signedUp();
    const claimed: string[][] = [];
    const claim = async (tokens: string[]) => (claimed.push(tokens), {});
    const save = saveToken(saveToken(emptySave(), '2026-12-02', 'today'), '2026-12-01', 'yesterday');
    await syncProgress(user, { save }, deps(accounts), claim);
    await syncProgress(user, { save }, deps(accounts), claim);
    expect(claimed.map(t => t.sort())).toEqual([['today', 'yesterday'], ['today', 'yesterday']]);
  });

  test('a big import is claimed in batches over the next syncs, none left anonymous', async () => {
    const { accounts, user } = await signedUp();
    const old = Array.from({ length: 45 }, (_, i) => [new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10), `t${i}`] as const);
    const save = old.reduce((s, [date, token]) => saveToken(s, date, token), emptySave());
    const batches: string[][] = [];
    const claim = async (tokens: string[]) => (batches.push(tokens), {});
    for (let i = 0; i < 3; i++) await syncProgress(user, { save }, deps(accounts), claim);
    expect(batches.every(b => b.length <= 20)).toBe(true);
    expect(new Set(batches.flat()).size).toBe(45);
    expect(Object.keys(parseSave((await accounts.progress(user.id))?.save)!.ranked)).toHaveLength(45);
  });

  test("the account's own tokens for today and yesterday are claimed too, so a fresh device still names a late result", async () => {
    const { accounts, user } = await signedUp();
    await syncProgress(user, { save: saveToken(emptySave(), '2026-12-02', 'stored') }, deps(accounts), async () => ({}));
    const asked: string[][] = [];
    await syncProgress(user, { save: emptySave() }, deps(accounts), async tokens => (asked.push(tokens), {}));
    expect(asked).toEqual([['stored']]);
  });

  test('a made up future date is not claimed again on every sync', async () => {
    const { accounts, user } = await signedUp();
    const claimed: string[][] = [];
    const claim = async (tokens: string[]) => (claimed.push(tokens), {});
    const save = saveToken(emptySave(), '2099-01-01', 'future');
    await syncProgress(user, { save }, deps(accounts), claim);
    await syncProgress(user, { save }, deps(accounts), claim);
    expect(claimed).toEqual([['future'], []]);
  });

  test('a failed claim saves nothing, so the next sync claims those tokens again', async () => {
    const { accounts, user } = await signedUp();
    const save = saveToken(emptySave(), '2026-12-01', 'a');
    const failing = async () => {
      throw new Error('db down');
    };
    await expect(syncProgress(user, { save }, deps(accounts), failing)).rejects.toThrow('db down');
    expect(await accounts.progress(user.id)).toBeUndefined();
    const claimed: string[][] = [];
    await syncProgress(user, { save }, deps(accounts), async tokens => (claimed.push(tokens), {}));
    expect(claimed).toEqual([['a']]);
  });

  test('the saved token for a day is the one the account owns on the leaderboard, whatever the merge picked', async () => {
    const { accounts, user } = await signedUp();
    await syncProgress(user, { save: markSent(saveToken(emptySave(), '2026-12-02', 'lost'), '2026-12-02', 'lost') }, deps(accounts), async () => ({}));
    const device = markSent(saveToken(emptySave(), '2026-12-02', 'won'), '2026-12-02', 'won');
    const synced = await syncProgress(user, { save: device }, deps(accounts), async () => ({ '2026-12-02': 'won' }));
    expect(synced.ok && synced.save.ranked['2026-12-02']).toEqual({ token: 'won', sent: true });
  });

  test("both the account's and the device's token for a day are checked, so the account's real result keeps its day", async () => {
    const { accounts, user } = await signedUp();
    await syncProgress(user, { save: saveToken(emptySave(), '2026-12-02', 'account-result') }, deps(accounts), async () => ({}));
    const device = markSent(saveToken(emptySave(), '2026-12-02', 'anonymous'), '2026-12-02', 'anonymous');
    const asked: string[][] = [];
    const synced = await syncProgress(user, { save: device }, deps(accounts), async tokens => (asked.push(tokens), { '2026-12-02': 'account-result' }));
    expect(asked[0].sort()).toEqual(['account-result', 'anonymous']);
    expect(synced.ok && synced.save.ranked['2026-12-02']).toEqual({ token: 'account-result', sent: true });
  });

  test('two devices syncing at once both land, neither overwrites the other', async () => {
    const { accounts, user } = await signedUp();
    const [a, b] = await Promise.all([
      syncProgress(user, { save: saveToken(emptySave(), '2026-12-01', 'a') }, deps(accounts), noClaims),
      syncProgress(user, { save: saveToken(emptySave(), '2026-12-02', 'b') }, deps(accounts), noClaims),
    ]);
    expect(a.ok && b.ok).toBe(true);
    expect(Object.keys(parseSave((await accounts.progress(user.id))?.save)!.ranked).sort()).toEqual(['2026-12-01', '2026-12-02']);
  });

  test("a save that belongs to another account is refused, and nothing is claimed or written", async () => {
    const { accounts, user } = await signedUp();
    const claimed: string[][] = [];
    const save = { ...saveToken(emptySave(), '2026-12-02', 'alice-token'), owner: 'alice' };
    expect(await syncProgress(user, { save }, deps(accounts), async tokens => (claimed.push(tokens), {}))).toEqual({
      ok: false,
      status: 403,
      error: 'save belongs to another account',
    });
    expect(claimed).toEqual([]);
    expect(await accounts.progress(user.id)).toBeUndefined();
  });

  test('a body that is not a save is a 400', async () => {
    const { accounts, user } = await signedUp();
    expect(await syncProgress(user, { save: { version: 9 } }, deps(accounts), noClaims)).toEqual({ ok: false, status: 400, error: 'bad save' });
    expect(await syncProgress(user, null, deps(accounts), noClaims)).toEqual({ ok: false, status: 400, error: 'bad save' });
  });
});
