import { diffLines } from 'diff';
import type { Difficulty, Guess } from '@/game/game';
import type { LanguageId } from '@/languages';

/** A file the PR touches besides the one with the bug. It has no fix, since only the bug's line changes. */
export type OtherFile = { file: string; before: string; after: string };

// `answer.line` is a line number in `after`, the PR's version of the file with the bug.
export type Puzzle = {
  number: number;
  date: string;
  language: LanguageId;
  difficulty: Difficulty;
  title: string;
  description: string;
  file: string;
  before: string;
  after: string;
  fixed: string;
  // A multi-file PR's other files. Left out for a one-file PR.
  otherFiles?: OtherFile[];
  test: string;
  answer: Guess;
  comment: string;
  leads: [string, string];
  // Saved when the puzzle is made, so the reveal shows the real output without running code.
  proof: { failure: string };
};

export type DiffRow =
  | { kind: 'ctx'; oldNo: number; newNo: number; text: string }
  | { kind: 'del'; oldNo: number; text: string }
  | { kind: 'add'; newNo: number; text: string };

export function diffRows(before: string, after: string): DiffRow[] {
  const rows: DiffRow[] = [];
  let oldNo = 1;
  let newNo = 1;
  for (const part of diffLines(before, after)) {
    for (const text of part.value.replace(/\n$/, '').split('\n')) {
      if (part.added) rows.push({ kind: 'add', newNo: newNo++, text });
      else if (part.removed) rows.push({ kind: 'del', oldNo: oldNo++, text });
      else rows.push({ kind: 'ctx', oldNo: oldNo++, newNo: newNo++, text });
    }
  }
  return rows;
}

const MAX_FILES = 3;
const MAX_PR_LINES = 120;
// The proof writes these itself. A segment can't start with a dot, so no "..", and no leading slash.
const PROOF_FILES = new Set(['code.ts', 'code.test.ts', 'vitest.config.mjs']);
const safePath = (path: string) => /^[\w-][\w.-]*(\/[\w-][\w.-]*)*$/.test(path) && !PROOF_FILES.has(path);

function multiFileProblems(p: Omit<Puzzle, 'proof'>): string[] {
  const files = prFiles(p);
  const problems: string[] = [];
  if (files.length < 2 || files.length > MAX_FILES) problems.push(`a multi-file pr has 2 or ${MAX_FILES} files, this one has ${files.length}`);
  const lines = files.reduce((n, f) => n + f.after.replace(/\n$/, '').split('\n').length, 0);
  if (lines > MAX_PR_LINES) problems.push(`a multi-file pr is at most ${MAX_PR_LINES} lines, this one is ${lines}`);
  const seen = new Set<string>();
  for (const { file } of files) {
    if (!safePath(file) || seen.has(file)) problems.push(`bad file path: ${file}`);
    seen.add(file);
  }
  return problems;
}

export function puzzleProblems(p: Omit<Puzzle, 'proof'>): string[] {
  const problems: string[] = p.otherFiles ? multiFileProblems(p) : [];
  const { line } = p.answer;
  if (!diffRows(p.before, p.after).some(r => r.kind === 'add' && r.newNo === line)) {
    problems.push(`answer line ${line} is not an added line`);
  } else if (!diffRows(p.after, p.fixed).some(r => r.kind === 'del' && r.oldNo === line)) {
    problems.push('the fix does not change the answer line');
  }
  return problems;
}

export type PrFile = OtherFile & { main: boolean };

/** Every file the PR touches, sorted by path so the bug's file is not always first. `main` marks the one with the bug. */
export const prFiles = (p: Pick<Puzzle, 'file' | 'before' | 'after' | 'otherFiles'>): PrFile[] =>
  [{ file: p.file, before: p.before, after: p.after, main: true }, ...(p.otherFiles ?? []).map(f => ({ ...f, main: false }))].sort((a, b) =>
    a.file.localeCompare(b.file),
  );

/** How a player sees a line: just its number in the main file, the file name too in one of the others. */
export const spot = (file: string | undefined, line: number) => (file ? `${file.split('/').at(-1)} line ${line}` : `line ${line}`);

export const todayMeta = (p: Pick<Puzzle, 'number' | 'date' | 'difficulty'> | undefined) => (p ? { number: p.number, date: p.date, difficulty: p.difficulty } : null);
