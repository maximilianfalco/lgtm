import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { difficultyFor } from '@/game/game';
import { puzzleProblems, type Puzzle } from './puzzle';

// The first cases, kept in git. prisma db seed loads them, the db holds every case after.
const DIR = join(process.cwd(), 'prisma', 'seed', 'puzzles');

export const readSeedPuzzles = (): Puzzle[] =>
  readdirSync(DIR)
    .filter(name => name.endsWith('.json'))
    .sort()
    .reverse()
    .map(name => JSON.parse(readFileSync(join(DIR, name), 'utf8')));

/** Shape checks plus the difficulty drawn for that day. */
export function puzzleDayProblems(puzzle: Puzzle): string[] {
  const problems = puzzleProblems(puzzle);
  const day = difficultyFor(puzzle.date);
  if (puzzle.difficulty !== day) problems.push(`difficulty is ${puzzle.difficulty} but ${puzzle.date} is a ${day} day`);
  return problems;
}

export function puzzleFileProblems(fileName: string, puzzle: Puzzle): string[] {
  const problems = puzzleDayProblems(puzzle);
  if (fileName !== `${puzzle.date}.json`) problems.push(`file name ${fileName} does not match date ${puzzle.date}`);
  return problems;
}
