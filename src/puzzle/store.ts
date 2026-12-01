import { prismaFor } from '@/db/client';
import type { Puzzle as Row } from '@/generated/prisma/client';
import type { Difficulty, Reason } from '@/game/game';
import type { LanguageId } from '@/languages';
import type { Puzzle } from './puzzle';

/** The daily cases. `save` refuses a day that has one, unless `replace` is set. `all` is newest first. */
export interface PuzzleStore {
  all(): Promise<Puzzle[]>;
  forDate(date: string): Promise<Puzzle | undefined>;
  save(puzzle: Puzzle, options?: { replace?: boolean }): Promise<void>;
}

export class MemoryPuzzles implements PuzzleStore {
  private byDate = new Map<string, Puzzle>();

  constructor(puzzles: Puzzle[] = []) {
    for (const p of puzzles) this.byDate.set(p.date, p);
  }

  async all() {
    return [...this.byDate.values()].sort((a, b) => b.date.localeCompare(a.date));
  }

  async forDate(date: string) {
    return this.byDate.get(date);
  }

  async save(puzzle: Puzzle, { replace = false } = {}) {
    if (this.byDate.has(puzzle.date) && !replace) throw new Error(`a puzzle for ${puzzle.date} already exists`);
    this.byDate.set(puzzle.date, puzzle);
  }
}

const toRow = ({ answer, leads, proof, ...rest }: Puzzle): Omit<Row, 'createdAt'> => ({
  ...rest,
  answerLine: answer.line,
  answerReason: answer.reason,
  leads,
  proofFailure: proof.failure,
});

const fromRow = ({ answerLine, answerReason, leads, proofFailure, createdAt: _, language, difficulty, ...rest }: Row): Puzzle => ({
  ...rest,
  language: language as LanguageId,
  difficulty: difficulty as Difficulty,
  answer: { line: answerLine, reason: answerReason as Reason },
  leads: leads as [string, string],
  proof: { failure: proofFailure },
});

export class PostgresPuzzles implements PuzzleStore {
  constructor(private url: string) {}

  async all() {
    return (await prismaFor(this.url).puzzle.findMany({ orderBy: { date: 'desc' } })).map(fromRow);
  }

  async forDate(date: string) {
    const row = await prismaFor(this.url).puzzle.findUnique({ where: { date } });
    return row ? fromRow(row) : undefined;
  }

  async save(puzzle: Puzzle, { replace = false } = {}) {
    const data = toRow(puzzle);
    const db = prismaFor(this.url).puzzle;
    await (replace ? db.upsert({ where: { date: puzzle.date }, create: data, update: data }) : db.create({ data }));
  }
}

export function puzzleStore(): PuzzleStore {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set. Locally, run npm run db:up');
  return new PostgresPuzzles(url);
}
