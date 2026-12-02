import { z } from 'zod';
import { REASONS, difficultyFor, type Difficulty } from '../../src/game/game';
import { LANGUAGES, type LanguageId } from '../../src/languages';
import { puzzleProblems, type Puzzle } from '../../src/puzzle/puzzle';
import { log } from '../../src/log/log';
import { prove, type TestRunner } from '../proof/prove';
import { RUNNERS } from '../proof/runners';
import { KINDS } from './kinds';

export const DraftSchema = z.object({
  title: z.string(),
  description: z.string(),
  file: z.string(),
  before: z.string(),
  after: z.string(),
  fixed: z.string(),
  test: z.string(),
  answer: z.object({ line: z.number().int(), reason: z.enum(REASONS) }),
  comment: z.string(),
  leads: z.tuple([z.string(), z.string()]),
});
export type Draft = z.infer<typeof DraftSchema>;

/** Sends a prompt to a model and returns its JSON reply, parsed. Any provider works. */
export type Drafter = (prompt: string, signal?: AbortSignal) => Promise<unknown>;

type Meta = { number: number; date: string; language: LanguageId };

const TRIES = 3;

/** A recent case: its title, and the buggy line when it has one. */
export type Recent = { title: string; bug?: string };

const HOW_HARD: Record<Difficulty, string> = {
  easy: 'an obvious bug a junior dev would catch',
  medium: 'a bug that needs a moment of thought',
  hard: 'a subtle bug that looks fine',
};


const bugKind = (difficulty: Difficulty, number: number) => KINDS[difficulty][(number - 1) % KINDS[difficulty].length];

function prompt({ language, number }: Meta, difficulty: Difficulty, problems: string[], recent: Recent[]): string {
  const { label } = LANGUAGES[language];
  const runner = RUNNERS[language];
  return [
    `Write a small ${label} pull request for a code review puzzle. The PR adds one real bug, ${HOW_HARD[difficulty]}: ${bugKind(difficulty, number)}.`,
    'Return JSON with these fields:',
    '- title, description: the PR as its author would write it. Do not hint at the bug.',
    '- file: a plausible file path.',
    '- before: the file before the PR. after: the file after the PR, 20 to 60 lines, with the bug.',
    '- fixed: `after` with only the buggy line changed so the bug is gone.',
    `- test: one test that fails on \`after\` and passes on \`fixed\`. In it, ${runner.importHint}.`,
    '- answer.line: the 1-based line number in `after` with the bug. It must be a line the PR added or changed.',
    `- answer.reason: one of ${REASONS.join(', ')}.`,
    '- comment: the review comment a good reviewer leaves on that line, short and kind.',
    '- leads: exactly 2 hints. The first is vague and points at the area, the second is sharper. Neither names the line.',
    'Use only the standard library. No real people, companies or customer data.',
    ...(recent.length ? ['Recent cases. Pick a different topic and a different bug:', ...recent.map(r => `- ${r.title}${r.bug ? `, bug line: \`${r.bug}\`` : ''}`)] : []),
    ...(problems.length ? ['Your last draft was rejected. Fix these problems:', ...problems.map(p => `- ${p}`)] : []),
  ].join('\n');
}

const sameTitle = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Asks for drafts until one has a single, proven bug and a new title. Sends each rejection back as feedback. */
export async function makePuzzle(
  meta: Meta,
  draft: Drafter,
  { recent = [] as Recent[], run, signal }: { recent?: Recent[]; run?: TestRunner; signal?: AbortSignal } = {},
): Promise<Puzzle> {
  const difficulty = difficultyFor(meta.date);
  let problems: string[] = [];
  for (let attempt = 1; attempt <= TRIES; attempt++) {
    signal?.throwIfAborted();
    if (attempt > 1) log.warn({ date: meta.date, attempt: attempt - 1, problems }, 'draft rejected');
    const parsed = DraftSchema.safeParse(await draft(prompt(meta, difficulty, problems, recent), signal));
    if (!parsed.success) {
      problems = parsed.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`);
      continue;
    }
    const puzzle = { ...parsed.data, ...meta, difficulty };
    problems = puzzleProblems(puzzle);
    if (recent.some(r => sameTitle(r.title, puzzle.title))) problems.push(`title "${puzzle.title}" repeats a recent case. Pick a new topic`);
    if (problems.length) continue;
    const proof = await prove(puzzle, run, signal);
    if (proof.ok) {
      log.info({ date: meta.date, attempt, line: puzzle.answer.line, reason: puzzle.answer.reason }, 'puzzle proven');
      return { ...puzzle, proof: { failure: proof.failure } };
    }
    problems = [proof.problem];
  }
  log.warn({ date: meta.date, attempt: TRIES, problems }, 'draft rejected');
  throw new Error(`no good puzzle after ${TRIES} drafts: ${problems.join('; ')}`);
}
