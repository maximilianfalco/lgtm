import { describe, expect, test } from 'vitest';
import { readSeedPuzzles, puzzleFileProblems } from './files';
import type { Puzzle } from './puzzle';

const puzzle = readSeedPuzzles().find(p => p.date === '2026-11-28') as Puzzle;

describe('readSeedPuzzles', () => {
  test('reads every seed file, newest first', () => {
    const dates = readSeedPuzzles().map(p => p.date);
    expect(dates).toContain('2026-11-28');
    expect(dates).toEqual([...dates].sort().reverse());
  });
});

describe('puzzleFileProblems', () => {
  test('a good file has none', () => {
    expect(puzzleFileProblems('2026-11-28.json', puzzle)).toEqual([]);
  });

  test('the file name must be the date', () => {
    expect(puzzleFileProblems('2026-11-27.json', puzzle)).toEqual(['file name 2026-11-27.json does not match date 2026-11-28']);
  });

  test('the difficulty must match the weekday', () => {
    expect(puzzleFileProblems('2026-11-28.json', { ...puzzle, difficulty: 'hard' })).toEqual([
      'difficulty is hard but 2026-11-28 is a medium day',
    ]);
  });
});
