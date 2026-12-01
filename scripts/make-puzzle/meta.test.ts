import { describe, expect, test } from 'vitest';
import { puzzleMeta } from './meta';

const puzzles = [
  { date: '2026-11-29', number: 42 },
  { date: '2026-11-28', number: 41 },
];

describe('puzzleMeta', () => {
  test('numbers follow the calendar from the nearest puzzle, so a skipped day keeps its number', () => {
    expect(puzzleMeta(puzzles, '2026-12-01')).toEqual({ number: 44, date: '2026-12-01', language: 'typescript' });
  });

  test('works backwards too', () => {
    expect(puzzleMeta(puzzles, '2026-11-25').number).toBe(38);
  });

  test('starts at 1 with no puzzles', () => {
    expect(puzzleMeta([], '2026-12-01').number).toBe(1);
  });

  test('refuses a date that already has a puzzle', () => {
    expect(() => puzzleMeta(puzzles, '2026-11-29')).toThrow('a puzzle for 2026-11-29 already exists');
  });

  test('with replace, a date that has a puzzle keeps its number', () => {
    expect(puzzleMeta(puzzles, '2026-11-29', { replace: true }).number).toBe(42);
  });

  test('refuses a date that is not YYYY-MM-DD', () => {
    expect(() => puzzleMeta(puzzles, '12/01/2026')).toThrow('YYYY-MM-DD');
  });
});
