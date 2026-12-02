import { describe, expect, test, vi } from 'vitest';
import type { Puzzle } from '../../src/puzzle/puzzle';
import { MemoryPuzzles } from '../../src/puzzle/store';
import type { Draft } from './make';
import type { TestRunner } from '../proof/prove';
import { makeAndSave } from './save';

const draft: Draft = {
  title: 'Double the score bonus',
  description: 'Bonus should be twice the score.',
  file: 'src/bonus.ts',
  before: 'export const bonus = (score: number) => score;\n',
  after: 'export const bonus = (score: number) => score + 2;\n',
  fixed: 'export const bonus = (score: number) => score * 2;\n',
  test: "import { expect, test } from 'vitest';\nimport { bonus } from './code';\ntest('doubles', () => expect(bonus(5)).toBe(10));\n",
  answer: { line: 1, reason: 'bug' },
  comment: 'this adds 2 instead of doubling.',
  leads: ['Read the PR title, then read the return.', 'What should bonus(5) be?'],
};
const yesterday = { date: '2026-12-01', number: 44, title: 'Add pagination helper' } as Puzzle;
const makePuzzle_ = (drafter: (prompt: string) => Promise<Draft>, puzzles: Puzzle[]) => makeAndSave('2026-12-02', { store: new MemoryPuzzles(puzzles), drafter });

describe('makeAndSave', { timeout: 60_000 }, () => {
  test('saves the proven puzzle in the store, numbered after the last one', async () => {
    const store = new MemoryPuzzles([yesterday]);
    await makeAndSave('2026-12-02', { store, drafter: async () => draft });
    expect(await store.forDate('2026-12-02')).toMatchObject({ number: 45, title: 'Double the score bonus' });
  });

  test('tells the model the buggy line of recent cases from the store', async () => {
    const lastWeek = { ...yesterday, date: '2026-11-25', number: 38, title: 'Clamp the volume', after: 'const a = 1;\nif (v > max) v = max;\n', answer: { line: 2, reason: 'bug' } } as Puzzle;
    const drafter = vi.fn(async (_prompt: string) => draft);
    await makePuzzle_(drafter, [yesterday, lastWeek]);
    expect(drafter.mock.calls[0][0]).toContain('- Clamp the volume, bug line: `if (v > max) v = max;`');
  });

  test('tells the model the recent titles from the store', async () => {
    const drafter = vi.fn(async (_prompt: string) => draft);
    await makeAndSave('2026-12-02', { store: new MemoryPuzzles([yesterday]), drafter });
    expect(drafter.mock.calls[0][0]).toContain('- Add pagination helper');
  });

  test('when filling past days, tells the model the titles nearest in date, not just the newest', async () => {
    const newer = Array.from({ length: 14 }, (_, i) => ({ date: `2026-12-${String(10 + i).padStart(2, '0')}`, number: 60 + i, title: `Newer ${i}` }) as Puzzle);
    const neighbour = { date: '2026-11-16', number: 29, title: 'Account for leap years' } as Puzzle;
    const drafter = vi.fn(async (_prompt: string) => draft);
    await makeAndSave('2026-11-17', { store: new MemoryPuzzles([...newer, neighbour]), drafter });
    expect(drafter.mock.calls[0][0]).toContain('- Account for leap years');
  });

  test('proves the draft with the runner it is given', async () => {
    const files: string[] = [];
    const run: TestRunner = async job => {
      files.push(job.files['code.ts']);
      return files.length === 1 ? { pass: false, output: 'AssertionError: expected 7 to be 10' } : { pass: true };
    };
    const saved = await makeAndSave('2026-12-02', { store: new MemoryPuzzles([yesterday]), drafter: async () => draft, run });
    expect(files).toEqual([draft.after, draft.fixed]);
    expect(saved.proof.failure).toBe('AssertionError: expected 7 to be 10');
  });

  test('refuses a day that has a case unless replace is set', async () => {
    const store = new MemoryPuzzles([yesterday]);
    await expect(makeAndSave('2026-12-01', { store, drafter: async () => draft })).rejects.toThrow('already exists');
    await makeAndSave('2026-12-01', { store, drafter: async () => draft, replace: true });
    expect(await store.forDate('2026-12-01')).toMatchObject({ number: 44, title: 'Double the score bonus' });
  });
});
