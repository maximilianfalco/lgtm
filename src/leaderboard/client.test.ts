import { describe, expect, test } from 'vitest';
import { guess, newGame, openCase } from '@/game/game';
import { percentileText, resultBody } from './client';

const solved = guess(openCase(newGame(), 0), { line: 1, reason: 'bug' }, { line: 1, reason: 'bug' }, 5000);
const ok = { status: 'ok' as const, solvers: 12, medianMs: 1, firstTryRate: 1, buckets: [] };

describe('resultBody', () => {
  test('sends the token and how the case ended, never a time', () => {
    expect(resultBody('abc', { ...solved, leadsUsed: 2 })).toEqual({ token: 'abc', tries: 1, leadsUsed: 2, status: 'solved' });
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
    expect(percentileText({ status: 'too-few', solvers: 3 }, true)).toBe('Not enough solvers yet');
  });

  test('an unavailable board or a solve with no percentile is not ranked', () => {
    expect(percentileText({ status: 'unavailable' }, true)).toBe('Not ranked today');
    expect(percentileText({ ...ok, percentile: null }, true)).toBe('Not ranked today');
  });
});
