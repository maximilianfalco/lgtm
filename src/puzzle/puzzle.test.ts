import { describe, expect, test } from 'vitest';
import { diffRows, puzzleProblems, type Puzzle } from './puzzle';

const before = 'const a = 1;\nconst b = 2;\nexport const sum = a + b;\n';
const after = 'const a = 1;\nconst b = 3;\nconst c = 4;\nexport const sum = a + b;\n';

const puzzle: Puzzle = {
  number: 1,
  date: '2026-11-30',
  language: 'typescript',
  difficulty: 'easy',
  title: 'Bump b',
  description: 'Changes b.',
  file: 'src/sum.ts',
  before,
  after,
  fixed: after.replace('const b = 3', 'const b = 2'),
  test: '',
  answer: { line: 2, reason: 'bug' },
  comment: 'b should stay 2.',
  leads: ['Look at b.', 'Was b meant to change?'],
  proof: { failure: 'AssertionError: expected 3 to be 2' },
};

describe('diffRows', () => {
  test('numbers context and added lines by the new file, removed lines by the old file', () => {
    expect(diffRows(before, after)).toEqual([
      { kind: 'ctx', oldNo: 1, newNo: 1, text: 'const a = 1;' },
      { kind: 'del', oldNo: 2, text: 'const b = 2;' },
      { kind: 'add', newNo: 2, text: 'const b = 3;' },
      { kind: 'add', newNo: 3, text: 'const c = 4;' },
      { kind: 'ctx', oldNo: 3, newNo: 4, text: 'export const sum = a + b;' },
    ]);
  });
});

describe('puzzleProblems', () => {
  test('a good puzzle has none', () => {
    expect(puzzleProblems(puzzle)).toEqual([]);
  });

  test('the answer must be an added line', () => {
    expect(puzzleProblems({ ...puzzle, answer: { line: 1, reason: 'bug' } })).toEqual([
      'answer line 1 is not an added line',
    ]);
  });

  test('the fix must change the answer line', () => {
    expect(puzzleProblems({ ...puzzle, fixed: after })).toEqual(['the fix does not change the answer line']);
  });
});
