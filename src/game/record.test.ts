import { describe, expect, test } from 'vitest';
import { emptySave, recordGame } from '@/storage/save';
import { guess, newGame, openCase, takeLead, type Game } from './game';
import { msUntilNextCase, recordStats } from './record';

const answer = { line: 9, reason: 'security' } as const;
const solveIn = (tries: number, ms: number, leads = 0): Game => {
  let game = openCase(newGame(), 0);
  for (let i = 0; i < leads; i++) game = takeLead(game);
  for (let line = 1; line < tries; line++) game = guess(game, answer, { line, reason: 'bug' }, ms);
  return guess(game, answer, answer, ms);
};
const miss = (): Game => solveIn(4, 90_000);
const daily = (date: string) => ({ date, language: 'typescript' as const, kind: 'daily' as const });

describe('recordStats', () => {
  test('an empty save has zeros and no times', () => {
    expect(recordStats(emptySave(), '2026-12-02')).toEqual({
      cases: 0,
      solveRate: 0,
      leadsUsed: 0,
      bestMs: undefined,
      averageMs: undefined,
      todayMs: undefined,
      triesNeeded: { 1: 0, 2: 0, 3: 0, missed: 0 },
      streaks: { daily: 0, bestDaily: 0, win: 0, bestWin: 0 },
    });
  });

  test('counts finished daily cases, times of solves, and tries needed', () => {
    let save = recordGame(emptySave(), daily('2026-11-30'), solveIn(1, 60_000));
    save = recordGame(save, daily('2026-12-01'), solveIn(2, 120_000, 1));
    save = recordGame(save, daily('2026-12-02'), miss());
    save = recordGame(save, { ...daily('2026-11-20'), kind: 'replay' }, solveIn(1, 1000));
    expect(recordStats(save, '2026-12-02')).toMatchObject({
      cases: 3,
      solveRate: 2 / 3,
      leadsUsed: 1,
      bestMs: 60_000,
      averageMs: 95_000,
      todayMs: 90_000,
      triesNeeded: { 1: 1, 2: 1, 3: 0, missed: 1 },
      streaks: { daily: 3, win: 0, bestWin: 2 },
    });
  });

  test('a case still in play is not counted yet', () => {
    const save = recordGame(emptySave(), daily('2026-12-02'), openCase(newGame(), 0));
    expect(recordStats(save, '2026-12-02').cases).toBe(0);
  });
});

describe('msUntilNextCase', () => {
  test('counts down to the next midnight in UTC', () => {
    expect(msUntilNextCase(Date.parse('2026-12-02T23:59:00Z'))).toBe(60_000);
    expect(msUntilNextCase(Date.parse('2026-12-02T00:00:00Z'))).toBe(86_400_000);
  });
});
