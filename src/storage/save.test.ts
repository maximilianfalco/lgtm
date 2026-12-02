import { describe, expect, test } from 'vitest';
import { guess, newGame, openCase, takeLead } from '@/game/game';
import { SAVE_KEY, emptySave, forgetDay, loadSave, markSent, mergeSaves, parseSave, recordGame, saveToken, savedStreaks, unsentToken, updateSettings, writeSave } from './save';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    data,
  };
}

const throwing = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
};

const solved = guess(openCase(newGame(), 0), { line: 1, reason: 'bug' }, { line: 1, reason: 'bug' }, 5000);
const daily = (date: string) => ({ date, language: 'typescript' as const, kind: 'daily' as const });

describe('loadSave', () => {
  test('nothing saved gives an empty save with default settings', () => {
    expect(loadSave(memoryStorage())).toEqual(emptySave());
    expect(emptySave().settings).toEqual({ layout: 'inline', theme: 'system', reduceMotion: false, seenHowTo: false, skipOfferClosed: false });
  });

  test('a save from before a setting existed gets that setting by default and keeps its own', () => {
    const old = { version: 1, daily: {}, replays: {}, ranked: {}, settings: { layout: 'panel', theme: 'dark', reduceMotion: true, seenHowTo: true } };
    expect(loadSave(memoryStorage({ [SAVE_KEY]: JSON.stringify(old) })).settings).toEqual({ ...old.settings, skipOfferClosed: false });
  });

  test('broken json or an old version gives an empty save', () => {
    expect(loadSave(memoryStorage({ [SAVE_KEY]: '{oops' }))).toEqual(emptySave());
    expect(loadSave(memoryStorage({ [SAVE_KEY]: '{"version":0}' }))).toEqual(emptySave());
  });

  test('blocked storage gives an empty save and writing does not throw', () => {
    expect(loadSave(throwing)).toEqual(emptySave());
    expect(() => writeSave(throwing, emptySave())).not.toThrow();
  });

  test('a save written before tokens existed loads with no tokens', () => {
    const old = JSON.stringify({ ...emptySave(), ranked: undefined });
    expect(loadSave(memoryStorage({ [SAVE_KEY]: old })).ranked).toEqual({});
  });

  test('a save written before tokens existed keeps its games and settings', () => {
    const played = updateSettings(recordGame(emptySave(), daily('2026-11-20'), solved), { theme: 'dark' });
    const old = JSON.stringify({ ...played, ranked: undefined });
    const loaded = loadSave(memoryStorage({ [SAVE_KEY]: old }));
    expect(loaded.daily).toEqual(played.daily);
    expect(loaded.settings.theme).toBe('dark');
  });

  test('a written save loads back the same', () => {
    const storage = memoryStorage();
    const save = updateSettings(recordGame(emptySave(), daily('2026-12-02'), solved), { layout: 'panel' });
    writeSave(storage, save);
    expect(loadSave(storage)).toEqual(save);
  });
});

describe('recordGame', () => {
  test('daily cases and archive replays are kept apart', () => {
    let save = recordGame(emptySave(), daily('2026-12-02'), solved);
    save = recordGame(save, { ...daily('2026-11-20'), kind: 'replay' }, solved);
    expect(save.daily).toEqual({ '2026-12-02': { typescript: solved } });
    expect(save.replays).toEqual({ '2026-11-20': { typescript: solved } });
  });
});

describe('savedStreaks', () => {
  test('streaks come from daily cases only, never replays', () => {
    let save = recordGame(emptySave(), daily('2026-12-01'), solved);
    save = recordGame(save, daily('2026-12-02'), solved);
    save = recordGame(save, { ...daily('2026-11-30'), kind: 'replay' }, solved);
    expect(savedStreaks(save, '2026-12-02')).toEqual({ daily: 2, bestDaily: 2, win: 2, bestWin: 2 });
  });
});

describe('open tokens', () => {
  test('a token is saved per date and is unsent', () => {
    const save = saveToken(emptySave(), '2026-12-02', 'abc');
    expect(save.ranked).toEqual({ '2026-12-02': { token: 'abc', sent: false } });
    expect(unsentToken(save, '2026-12-02')).toBe('abc');
  });

  test('a second token for the same date does not replace the first', () => {
    const save = saveToken(saveToken(emptySave(), '2026-12-02', 'first'), '2026-12-02', 'second');
    expect(save.ranked['2026-12-02'].token).toBe('first');
  });

  test('a sent result is not due again but keeps its token', () => {
    const save = markSent(saveToken(emptySave(), '2026-12-02', 'abc'), '2026-12-02', 'abc');
    expect(unsentToken(save, '2026-12-02')).toBeUndefined();
    expect(save.ranked['2026-12-02'].token).toBe('abc');
  });

  test('a sent result becomes the token for its day, even if a sync swapped in another one meanwhile', () => {
    const save = { ...saveToken(emptySave(), '2026-12-02', 'account'), owner: 'falco' };
    expect(markSent(save, '2026-12-02', 'mine', 'falco').ranked['2026-12-02']).toEqual({ token: 'mine', sent: true });
  });

  test("an old anonymous result landing after a login and logout leaves the next anonymous player's token alone", () => {
    const save = saveToken(emptySave(), '2026-12-02', 'next-player');
    expect(markSent(save, '2026-12-02', 'old', undefined)).toEqual(save);
  });

  test('an anonymous result that lands after the device logged in is marked sent, so the next sync names it', () => {
    const save = { ...saveToken(emptySave(), '2026-12-02', 'mine'), owner: 'falco' };
    expect(markSent(save, '2026-12-02', 'mine', undefined).ranked['2026-12-02']).toEqual({ token: 'mine', sent: true });
    expect(markSent(save, '2026-12-02', 'other', undefined)).toEqual(save);
  });

  test('a sent result for another account marks nothing', () => {
    const save = { ...saveToken(emptySave(), '2026-12-02', 'bob'), owner: 'bob' };
    expect(markSent(save, '2026-12-02', 'alice', 'alice')).toEqual(save);
  });

  test('a date with no token has nothing to send', () => {
    expect(unsentToken(emptySave(), '2026-12-02')).toBeUndefined();
    expect(unsentToken(markSent(emptySave(), '2026-12-02', 'abc'), '2026-12-02')).toBeUndefined();
  });

  test('recording a game keeps the token', () => {
    const save = recordGame(saveToken(emptySave(), '2026-12-02', 'abc'), daily('2026-12-02'), solved);
    expect(save.ranked['2026-12-02'].token).toBe('abc');
  });
});

describe('forgetDay', () => {
  test("drops the day's daily game and open token, and keeps other days and replays", () => {
    const game = openCase(newGame(), 1);
    let save = recordGame(emptySave(), { date: '2026-11-30', language: 'typescript', kind: 'daily' }, game);
    save = recordGame(save, { date: '2026-11-29', language: 'typescript', kind: 'daily' }, game);
    save = recordGame(save, { date: '2026-11-30', language: 'typescript', kind: 'replay' }, game);
    save = saveToken(saveToken(save, '2026-11-30', 'today-token'), '2026-11-29', 'old-token');

    const after = forgetDay(save, '2026-11-30');

    expect(after.daily).toEqual({ '2026-11-29': { typescript: game } });
    expect(after.ranked).toEqual({ '2026-11-29': { token: 'old-token', sent: false } });
    expect(after.replays).toEqual(save.replays);
  });
});

describe('parseSave', () => {
  test('a save from the server gets missing settings filled in', () => {
    const parsed = parseSave({ version: 1, daily: {}, replays: {}, ranked: {}, settings: { theme: 'dark' } });
    expect(parsed).toEqual({ ...emptySave(), settings: { ...emptySave().settings, theme: 'dark' } });
  });

  test.each([[null], ['text'], [{ version: 2 }], [{ version: 1, daily: [] }], [{ version: 1, daily: {}, replays: {}, ranked: 'x' }]])('refuses %j', raw => {
    expect(parseSave(raw)).toBeNull();
  });

  test('keeps the account a save belongs to, and which login it is on', () => {
    expect(parseSave({ ...emptySave(), owner: 'falco' })?.owner).toBe('falco');
    expect(parseSave({ ...emptySave(), owner: 'falco', login: 'abc' })?.login).toBe('abc');
    expect(parseSave({ ...emptySave(), owner: 7 })).not.toHaveProperty('owner');
  });

  test("keeps the file of a try in one of the pr's other files, and drops a game whose try file is not text", () => {
    const missed = { ...solved, tries: [{ file: 'web/profile.ts', line: 3, reason: 'bug', hit: false }] };
    const raw = { ...emptySave(), daily: { '2026-12-01': { typescript: missed } }, replays: { '2026-11-01': { typescript: { ...missed, tries: [{ ...missed.tries[0], file: 7 }] } } } };
    expect(parseSave(raw)).toEqual({ ...emptySave(), daily: { '2026-12-01': { typescript: missed } } });
  });

  test('drops broken games, tokens and settings, and keeps the good ones', () => {
    const raw = {
      version: 1,
      daily: { '2026-12-01': { typescript: solved }, '2026-12-02': { typescript: { status: 'playing' } }, '2026-12-03': null },
      replays: { '2026-11-01': { typescript: { ...solved, tries: [{ line: 'x' }] } } },
      ranked: { '2026-12-01': { token: 't', sent: true }, '2026-12-02': null, '2026-12-03': { token: 5, sent: false } },
      settings: { theme: 'dark', layout: 7, reduceMotion: 'yes' },
    };
    expect(parseSave(raw)).toEqual({
      ...emptySave(),
      daily: { '2026-12-01': { typescript: solved } },
      ranked: { '2026-12-01': { token: 't', sent: true } },
      settings: { ...emptySave().settings, theme: 'dark' },
    });
  });
});

describe('mergeSaves', () => {
  const playing = openCase(newGame(), 0);
  const missed = [1, 2, 3].reduce((g, line) => guess(g, { line: 9, reason: 'bug' }, { line, reason: 'bug' }, 9000), playing);
  const withGame = (date: string, game: ReturnType<typeof newGame>) => recordGame(emptySave(), daily(date), game);

  test('keeps days from both sides', () => {
    const merged = mergeSaves(withGame('2026-12-01', solved), withGame('2026-11-30', missed));
    expect(Object.keys(merged.daily).sort()).toEqual(['2026-11-30', '2026-12-01']);
  });

  test('a finished game beats one still playing or unopened, from either side', () => {
    expect(mergeSaves(withGame('2026-12-01', playing), withGame('2026-12-01', solved)).daily['2026-12-01'].typescript).toEqual(solved);
    expect(mergeSaves(withGame('2026-12-01', solved), withGame('2026-12-01', newGame())).daily['2026-12-01'].typescript).toEqual(solved);
  });

  test('when both finished a day, the account keeps the one it had first', () => {
    expect(mergeSaves(withGame('2026-12-01', solved), withGame('2026-12-01', missed)).daily['2026-12-01'].typescript).toEqual(missed);
  });

  test('when both are mid game, the one with more tries wins', () => {
    const oneTry = guess(playing, { line: 9, reason: 'bug' }, { line: 1, reason: 'bug' }, 100);
    expect(mergeSaves(withGame('2026-12-01', playing), withGame('2026-12-01', oneTry)).daily['2026-12-01'].typescript).toEqual(oneTry);
  });

  test('a lead taken on either device stays taken, so its time cost is never lost', () => {
    const withLead = takeLead(playing);
    const oneTry = guess(playing, { line: 9, reason: 'bug' }, { line: 1, reason: 'bug' }, 100);
    const merged = (device: typeof playing, account: typeof playing) => mergeSaves(withGame('2026-12-01', device), withGame('2026-12-01', account)).daily['2026-12-01'].typescript;
    expect(merged(playing, withLead)?.leadsUsed).toBe(1);
    expect(merged(withLead, playing)?.leadsUsed).toBe(1);
    expect(merged(oneTry, withLead)).toEqual({ ...oneTry, leadsUsed: 1 });
  });

  test('a token whose result was sent beats one that was not, and otherwise the account keeps its token', () => {
    const device = markSent(saveToken(saveToken(emptySave(), '2026-12-01', 'device'), '2026-11-29', 'device-open'), '2026-12-01', 'device');
    const account = saveToken(saveToken(saveToken(emptySave(), '2026-12-01', 'account'), '2026-11-30', 'old'), '2026-11-29', 'account-open');
    expect(mergeSaves(device, account).ranked).toEqual({
      '2026-12-01': { token: 'device', sent: true },
      '2026-11-30': { token: 'old', sent: false },
      '2026-11-29': { token: 'account-open', sent: false },
    });
    expect(mergeSaves(markSent(account, '2026-11-30', 'old'), account).ranked['2026-11-30']).toEqual({ token: 'old', sent: true });
  });

  test('the merged save has no owner, the device sets its own', () => {
    expect(mergeSaves({ ...emptySave(), owner: 'falco', login: 'a' }, { ...emptySave(), owner: 'bob' })).not.toHaveProperty('owner');
    expect(mergeSaves({ ...emptySave(), owner: 'falco', login: 'a' }, emptySave())).not.toHaveProperty('login');
  });

  test('settings come from the device that just synced', () => {
    const device = updateSettings(emptySave(), { theme: 'dark' });
    expect(mergeSaves(device, updateSettings(emptySave(), { theme: 'light' })).settings.theme).toBe('dark');
  });
});
