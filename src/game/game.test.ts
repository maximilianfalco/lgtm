import { describe, expect, test } from 'vitest';
import { MAX_LEADS, MAX_TRIES, difficultyFor, elapsedMs, guess, newGame, openCase, shareText, takeLead, type Game } from './game';

const answer = { line: 14, reason: 'security' } as const;
const opened = (at = 0) => openCase(newGame(), at);
const missAll = (game: Game) => {
  for (let line = 1; line <= MAX_TRIES; line++) game = guess(game, answer, { line, reason: 'bug' }, 1000 * line);
  return game;
};

describe('openCase', () => {
  test('a new case is unopened until the player opens it', () => {
    expect(newGame()).toEqual({ tries: [], status: 'unopened', leadsUsed: 0 });
    expect(opened(500)).toEqual({ tries: [], status: 'playing', leadsUsed: 0, openedAt: 500 });
  });

  test('guesses on an unopened case are ignored', () => {
    const game = newGame();
    expect(guess(game, answer, answer, 10)).toBe(game);
  });

  test('opening twice keeps the first start time', () => {
    const game = opened(500);
    expect(openCase(game, 900)).toBe(game);
  });
});

describe('guess', () => {
  test('a wrong line uses a try and keeps playing', () => {
    const game = guess(opened(), answer, { line: 3, reason: 'bug' }, 10);
    expect(game.tries).toEqual([{ line: 3, reason: 'bug', hit: false }]);
    expect(game.status).toBe('playing');
  });

  test("a line in one of the pr's other files is a miss, even on the answer's line number", () => {
    const game = guess(opened(), answer, { file: 'web/profile.ts', line: 14, reason: 'bug' }, 10);
    expect(game.tries).toEqual([{ file: 'web/profile.ts', line: 14, reason: 'bug', hit: false }]);
    expect(game.status).toBe('playing');
  });

  test('the same line number in two files is two tries, the same line twice is one', () => {
    let game = guess(opened(), answer, { file: 'web/profile.ts', line: 3, reason: 'bug' }, 10);
    game = guess(game, answer, { line: 3, reason: 'bug' }, 11);
    game = guess(game, answer, { file: 'web/profile.ts', line: 3, reason: 'perf' }, 12);
    expect(game.tries.map(t => t.file ?? 'main')).toEqual(['web/profile.ts', 'main']);
  });

  test('the right line solves it, even with the wrong reason', () => {
    const game = guess(opened(), answer, { line: 14, reason: 'perf' }, 10);
    expect(game.status).toBe('solved');
    expect(game.tries.at(-1)).toEqual({ line: 14, reason: 'perf', hit: true, reasonRight: false });
  });

  test('running out of tries misses the puzzle', () => {
    expect(missAll(opened()).status).toBe('missed');
  });

  test('a finished game ignores more guesses', () => {
    const solved = guess(opened(), answer, answer, 10);
    expect(guess(solved, answer, { line: 2, reason: 'bug' }, 20)).toBe(solved);
  });

  test('tapping the same wrong line twice does not cost a second try', () => {
    const once = guess(opened(), answer, { line: 3, reason: 'bug' }, 10);
    expect(guess(once, answer, { line: 3, reason: 'perf' }, 20)).toBe(once);
  });
});

describe('elapsedMs', () => {
  test('the clock runs from opening to now while playing', () => {
    expect(elapsedMs(opened(1000), 4000)).toBe(3000);
  });

  test('the clock stops when the case is solved', () => {
    const solved = guess(opened(1000), answer, answer, 103_000);
    expect(elapsedMs(solved, 999_999)).toBe(102_000);
  });

  test('the clock stops when the case is missed', () => {
    expect(elapsedMs(missAll(opened(0)), 999_999)).toBe(3000);
  });

  test('an unopened case has no time', () => {
    expect(elapsedMs(newGame(), 5000)).toBe(0);
  });
});

describe('takeLead', () => {
  test('the first lead adds 10 seconds and the second adds 20 more', () => {
    const one = takeLead(opened(0));
    expect(elapsedMs(one, 5000)).toBe(15_000);
    expect(elapsedMs(takeLead(one), 5000)).toBe(35_000);
  });

  test('there are only two leads', () => {
    let game = opened(0);
    for (let i = 0; i <= MAX_LEADS; i++) game = takeLead(game);
    expect(game.leadsUsed).toBe(MAX_LEADS);
  });

  test('no leads before the case is open or after it is closed', () => {
    const unopened = newGame();
    expect(takeLead(unopened)).toBe(unopened);
    const solved = guess(opened(), answer, answer, 10);
    expect(takeLead(solved)).toBe(solved);
  });
});

describe('shareText', () => {
  const puzzle = { number: 41, language: 'typescript', difficulty: 'hard' } as const;

  test('shows each try, whether the reason was right, and the time', () => {
    let game = guess(opened(0), answer, { line: 3, reason: 'bug' }, 30_000);
    game = guess(game, answer, answer, 102_000);
    expect(shareText(puzzle, game)).toBe('lgtm #41 (ts, hard)\n🟥🟩 + reason ✅\n⏱ 1:42');
  });

  test('a wrong reason on the hit gets a cross', () => {
    const game = guess(opened(0), answer, { line: 14, reason: 'bug' }, 9_000);
    expect(shareText(puzzle, game)).toBe('lgtm #41 (ts, hard)\n🟩 + reason ❌\n⏱ 0:09');
  });

  test('leads used show next to the time', () => {
    const game = guess(takeLead(opened(0)), answer, answer, 30_000);
    expect(shareText(puzzle, game)).toBe('lgtm #41 (ts, hard)\n🟩 + reason ✅\n⏱ 0:40 (1 lead)');
  });

  test('a miss says so', () => {
    expect(shareText(puzzle, missAll(opened(0)))).toBe('lgtm #41 (ts, hard)\n🟥🟥🟥 missed\n⏱ 0:03');
  });
});

describe('difficultyFor', () => {
  test.each([
    ['2026-11-27', 'hard'],
    ['2026-11-28', 'medium'],
    ['2026-11-30', 'easy'],
    ['2026-12-01', 'easy'],
    ['2026-12-02', 'medium'],
    ['2026-12-03', 'medium'],
  ] as const)('days already made keep the weekday schedule: %s is %s', (date, difficulty) => {
    expect(difficultyFor(date)).toBe(difficulty);
  });

  test('from 2026-12-04 a date always draws the same difficulty', () => {
    expect(difficultyFor('2027-03-15')).toBe(difficultyFor('2027-03-15'));
  });

  test('from 2026-12-04 about half the days are easy, a quarter medium and a quarter hard', () => {
    const days = Array.from({ length: 2000 }, (_, i) => new Date(Date.UTC(2026, 11, 4 + i)).toISOString().slice(0, 10));
    const share = (d: string) => days.filter(day => difficultyFor(day) === d).length / days.length;
    expect(share('easy')).toBeCloseTo(0.5, 1);
    expect(share('medium')).toBeCloseTo(0.25, 1);
    expect(share('hard')).toBeCloseTo(0.25, 1);
  });

  test('from 2026-12-04 the draw does not follow the weekday', () => {
    const fridays = Array.from({ length: 50 }, (_, i) => new Date(Date.UTC(2026, 11, 4 + 7 * i)).toISOString().slice(0, 10));
    expect(new Set(fridays.map(difficultyFor)).size).toBe(3);
  });
});
