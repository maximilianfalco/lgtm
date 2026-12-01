import { describe, expect, test } from 'vitest';
import { guess, newGame, openCase, type Game } from '@/game/game';
import type { Puzzle } from '@/puzzle/puzzle';
import { accuseEvents, caseProps } from './events';

const puzzle = { number: 44, date: '2026-12-01', difficulty: 'easy', answer: { line: 23, reason: 'bug' } } as Puzzle;
const base = { case_number: 44, case_date: '2026-12-01', difficulty: 'easy', kind: 'daily' };
const playing = openCase(newGame(), 1_000);
const accuse = (game: Game, line: number, reason: 'bug' | 'perf', now = 61_000) => guess(game, puzzle.answer, { line, reason }, now);

describe('caseProps', () => {
  test('names the case and whether it is the daily or a replay', () => {
    expect(caseProps(puzzle, 'daily')).toEqual(base);
    expect(caseProps(puzzle, 'replay')).toMatchObject({ kind: 'replay' });
  });
});

describe('accuseEvents', () => {
  test('a wrong line is one line_accused event and the case goes on', () => {
    expect(accuseEvents(puzzle, 'daily', playing, accuse(playing, 13, 'bug'))).toEqual([
      ['line_accused', { ...base, try: 1, hit: false }],
    ]);
  });

  test('the right line also finishes the case, with the time and whether the charge was right', () => {
    const after = accuse(accuse(playing, 13, 'bug'), 23, 'perf');
    expect(accuseEvents(puzzle, 'daily', accuse(playing, 13, 'bug'), after)).toEqual([
      ['line_accused', { ...base, try: 2, hit: true, right_charge: false }],
      ['case_finished', { ...base, solved: true, tries: 2, time_ms: 60_000, leads_used: 0 }],
    ]);
  });

  test('the third miss finishes the case as missed', () => {
    const two = accuse(accuse(playing, 1, 'bug'), 2, 'bug');
    expect(accuseEvents(puzzle, 'replay', two, accuse(two, 3, 'bug')).at(-1)).toEqual([
      'case_finished',
      { ...base, kind: 'replay', solved: false, tries: 3, time_ms: 60_000, leads_used: 0 },
    ]);
  });

  test('a guess the game ignores sends nothing', () => {
    const once = accuse(playing, 13, 'bug');
    expect(accuseEvents(puzzle, 'daily', once, once)).toEqual([]);
  });
});
