import { describe, expect, test } from 'vitest';
import { MIN_SOLVERS, board, type Entry } from './percentile';

const solve = (seconds: number, tries = 1): Entry => ({ timeMs: seconds * 1000, tries, solved: true });
const miss: Entry = { timeMs: 50_000, tries: 3, solved: false };
const tenSolves = [20, 40, 50, 70, 80, 95, 100, 130, 160, 200].map(s => solve(s));

describe('board', () => {
  test('fewer than ten solvers shows no percentile', () => {
    const entries = tenSolves.slice(0, MIN_SOLVERS - 1);
    expect(board([...entries, miss])).toEqual({ status: 'too-few', solvers: 9 });
  });

  test('percentile is the share of other solvers who were slower', () => {
    const mine = tenSolves[2];
    expect(board(tenSolves, mine)).toMatchObject({ status: 'ok', solvers: 10, percentile: 78 });
  });

  test('the fastest beats everyone and the slowest beats no one', () => {
    expect(board(tenSolves, tenSolves[0])).toMatchObject({ percentile: 100 });
    expect(board(tenSolves, tenSolves[9])).toMatchObject({ percentile: 0 });
  });

  test('a miss, or no entry of your own, gets no percentile', () => {
    expect(board([...tenSolves, miss], miss)).toMatchObject({ status: 'ok', percentile: null });
    expect(board(tenSolves)).toMatchObject({ status: 'ok', percentile: null });
  });

  test('misses do not count as solvers or go in the histogram', () => {
    const result = board([...tenSolves, miss]);
    expect(result).toMatchObject({ solvers: 10 });
    if (result.status !== 'ok') throw new Error('expected ok');
    expect(result.buckets.reduce((sum, b) => sum + b.count, 0)).toBe(10);
  });

  test('median and first-try rate come from solvers only', () => {
    const entries = [...tenSolves.slice(0, 8), solve(170, 2), solve(200, 3), miss];
    expect(board(entries)).toMatchObject({ medianMs: 87_500, firstTryRate: 0.8 });
  });

  test('times go in 30 second buckets from zero to the slowest solve', () => {
    const result = board(tenSolves);
    if (result.status !== 'ok') throw new Error('expected ok');
    expect(result.buckets).toEqual([
      { fromMs: 0, toMs: 30_000, count: 1 },
      { fromMs: 30_000, toMs: 60_000, count: 2 },
      { fromMs: 60_000, toMs: 90_000, count: 2 },
      { fromMs: 90_000, toMs: 120_000, count: 2 },
      { fromMs: 120_000, toMs: 150_000, count: 1 },
      { fromMs: 150_000, toMs: 180_000, count: 1 },
      { fromMs: 180_000, toMs: 210_000, count: 1 },
    ]);
  });
});
