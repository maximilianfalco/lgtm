import { describe, expect, test } from 'vitest';
import { diffRows, prFiles, puzzleProblems, spot, type Puzzle } from './puzzle';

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

describe('prFiles', () => {
  test('a one-file pr is just its main file', () => {
    expect(prFiles(puzzle)).toEqual([{ file: puzzle.file, before, after, main: true }]);
  });

  test("lists every file sorted by path, so the bug's file is not always first", () => {
    const otherFiles = [
      { file: 'api/users.ts', before: '', after: 'export const a = 1;\n' },
      { file: 'web/profile.ts', before: '', after: 'export const b = 2;\n' },
    ];
    expect(prFiles({ ...puzzle, file: 'shared/types.ts', otherFiles }).map(f => [f.file, f.main])).toEqual([
      ['api/users.ts', false],
      ['shared/types.ts', true],
      ['web/profile.ts', false],
    ]);
  });
});

describe('spot', () => {
  test('a line in the main file is just its number', () => {
    expect(spot(undefined, 14)).toBe('line 14');
  });

  test("a line in one of the other files names the file", () => {
    expect(spot('web/views/profile.ts', 3)).toBe('profile.ts line 3');
  });
});

describe('puzzleProblems for a multi-file pr', () => {
  const other = (file: string, after = 'export const x = 1;\n') => ({ file, before: '', after });

  test('has 2 or 3 files in all', () => {
    const four = [other('a.ts'), other('b.ts'), other('c.ts')];
    expect(puzzleProblems({ ...puzzle, otherFiles: four })).toContain('a multi-file pr has 2 or 3 files, this one has 4');
    expect(puzzleProblems({ ...puzzle, otherFiles: [other('a.ts'), other('b.ts')] })).toEqual([]);
  });

  test('fits in 120 lines across its files', () => {
    const long = other('big.ts', 'export const x = 1;\n'.repeat(120));
    expect(puzzleProblems({ ...puzzle, otherFiles: [long] })).toContain('a multi-file pr is at most 120 lines, this one is 124');
  });

  test('keeps every path relative, inside the pr, used once and clear of the test files', () => {
    for (const bad of ['/etc/x.ts', '../x.ts', 'a/../../x.ts', 'code.test.ts', 'vitest.config.mjs', puzzle.file]) {
      expect(puzzleProblems({ ...puzzle, otherFiles: [other(bad)] })).toContain(`bad file path: ${bad}`);
    }
  });
});
