import { describe, expect, test } from 'vitest';
import type { Game } from './game';
import { streaks } from './streaks';

const solved: Game = { tries: [{ line: 1, reason: 'bug', hit: true, reasonRight: true }], status: 'solved', leadsUsed: 0 };
const missed: Game = {
  tries: [1, 2, 3].map(line => ({ line, reason: 'bug' as const, hit: false })),
  status: 'missed',
  leadsUsed: 0,
};
const openedOnly: Game = { tries: [], status: 'playing', leadsUsed: 0, openedAt: 0 };

const days = (...games: [string, Game][]) => games.map(([date, game]) => ({ date, game }));

describe('streaks', () => {
  test('no history means no streaks', () => {
    expect(streaks([], '2026-12-02')).toEqual({ daily: 0, bestDaily: 0, win: 0, bestWin: 0 });
  });

  test('solving every day grows both streaks', () => {
    const history = days(['2026-11-30', solved], ['2026-12-01', solved], ['2026-12-02', solved]);
    expect(streaks(history, '2026-12-02')).toEqual({ daily: 3, bestDaily: 3, win: 3, bestWin: 3 });
  });

  test('a miss keeps the daily streak but resets the win streak', () => {
    const history = days(['2026-11-30', solved], ['2026-12-01', solved], ['2026-12-02', missed]);
    expect(streaks(history, '2026-12-02')).toEqual({ daily: 3, bestDaily: 3, win: 0, bestWin: 2 });
  });

  test('a skipped day resets both', () => {
    const history = days(['2026-11-29', solved], ['2026-11-30', solved], ['2026-12-02', solved]);
    expect(streaks(history, '2026-12-02')).toEqual({ daily: 1, bestDaily: 2, win: 1, bestWin: 2 });
  });

  test('today not played yet does not break the streak', () => {
    const history = days(['2026-11-30', solved], ['2026-12-01', solved]);
    expect(streaks(history, '2026-12-02')).toMatchObject({ daily: 2, win: 2 });
  });

  test('opening the case without an accusation is not a try', () => {
    const history = days(['2026-12-01', solved], ['2026-12-02', openedOnly]);
    expect(streaks(history, '2026-12-02')).toMatchObject({ daily: 1, win: 1 });
    expect(streaks(days(['2026-12-01', openedOnly]), '2026-12-02')).toMatchObject({ daily: 0 });
  });

  test('more than one case on a day counts once, and any solve wins the day', () => {
    const history = days(['2026-12-01', missed], ['2026-12-01', solved], ['2026-12-02', solved]);
    expect(streaks(history, '2026-12-02')).toEqual({ daily: 2, bestDaily: 2, win: 2, bestWin: 2 });
  });

  test('a streak that ended before yesterday is gone', () => {
    const history = days(['2026-11-28', solved], ['2026-11-29', solved]);
    expect(streaks(history, '2026-12-02')).toEqual({ daily: 0, bestDaily: 2, win: 0, bestWin: 2 });
  });
});
