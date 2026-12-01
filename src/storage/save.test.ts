import { describe, expect, test } from 'vitest';
import { guess, newGame, openCase } from '@/game/game';
import { SAVE_KEY, emptySave, forgetDay, loadSave, markSent, recordGame, saveToken, savedStreaks, unsentToken, updateSettings, writeSave } from './save';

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
    const save = markSent(saveToken(emptySave(), '2026-12-02', 'abc'), '2026-12-02');
    expect(unsentToken(save, '2026-12-02')).toBeUndefined();
    expect(save.ranked['2026-12-02'].token).toBe('abc');
  });

  test('a date with no token has nothing to send', () => {
    expect(unsentToken(emptySave(), '2026-12-02')).toBeUndefined();
    expect(markSent(emptySave(), '2026-12-02')).toEqual(emptySave());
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
