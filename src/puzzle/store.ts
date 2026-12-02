import { prismaFor } from '@/db/client';
import type { Prisma, Puzzle as Row } from '@/generated/prisma/client';
import type { Difficulty, Reason } from '@/game/game';
import type { LanguageId } from '@/languages';
import type { OtherFile, Puzzle } from './puzzle';

/** What a list of cases shows. Reading only these keeps the archive cheap as it grows. */
export type CaseSummary = Pick<Puzzle, 'number' | 'date' | 'title' | 'difficulty' | 'language'>;

/** The daily cases. `save` refuses a day that has one, unless `replace` is set. Lists are newest first. */
export interface PuzzleStore {
  all(): Promise<Puzzle[]>;
  summaries(through: string): Promise<CaseSummary[]>;
  forDate(date: string): Promise<Puzzle | undefined>;
  forNumber(number: number): Promise<Puzzle | undefined>;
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

  async summaries(through: string) {
    return (await this.all()).filter(p => p.date <= through).map(({ number, date, title, difficulty, language }) => ({ number, date, title, difficulty, language }));
  }

  async forDate(date: string) {
    return this.byDate.get(date);
  }

  async forNumber(number: number) {
    return [...this.byDate.values()].find(p => p.number === number);
  }

  async save(puzzle: Puzzle, { replace = false } = {}) {
    if (this.byDate.has(puzzle.date) && !replace) throw new Error(`a puzzle for ${puzzle.date} already exists`);
    this.byDate.set(puzzle.date, puzzle);
  }
}

const toRow = ({ answer, leads, proof, otherFiles = [], ...rest }: Puzzle): Prisma.PuzzleCreateInput => ({
  ...rest,
  otherFiles,
  answerLine: answer.line,
  answerReason: answer.reason,
  leads,
  proofFailure: proof.failure,
});

// A one-file case reads back without `otherFiles`, the same as it was saved.
const fromRow = ({ answerLine, answerReason, leads, proofFailure, createdAt: _, language, difficulty, otherFiles, ...rest }: Row): Puzzle => ({
  ...rest,
  ...((otherFiles as OtherFile[]).length && { otherFiles: otherFiles as OtherFile[] }),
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

  async summaries(through: string) {
    const rows = await prismaFor(this.url).puzzle.findMany({
      where: { date: { lte: through } },
      orderBy: { date: 'desc' },
      select: { number: true, date: true, title: true, difficulty: true, language: true },
    });
    return rows.map(r => ({ ...r, difficulty: r.difficulty as Difficulty, language: r.language as LanguageId }));
  }

  async forDate(date: string) {
    const row = await prismaFor(this.url).puzzle.findUnique({ where: { date } });
    return row ? fromRow(row) : undefined;
  }

  async forNumber(number: number) {
    const row = await prismaFor(this.url).puzzle.findUnique({ where: { number } });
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
