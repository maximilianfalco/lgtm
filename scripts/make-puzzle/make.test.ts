import { afterEach, describe, expect, test, vi } from 'vitest';
import { log } from '../../src/log/log';
import { makePuzzle, type Draft } from './make';

const good: Draft = {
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
const meta = { number: 7, date: '2026-12-02', language: 'typescript' } as const;

const drafter = (...drafts: unknown[]) => {
  const prompts: string[] = [];
  const draft = async (prompt: string) => {
    prompts.push(prompt);
    return drafts[prompts.length - 1];
  };
  return { draft, prompts };
};

describe('makePuzzle', { timeout: 60_000 }, () => {
  afterEach(() => vi.restoreAllMocks());

  test('a good draft becomes a puzzle with the day and difficulty filled in', async () => {
    const { draft } = drafter(good);
    expect(await makePuzzle(meta, draft)).toEqual({
      ...good,
      ...meta,
      difficulty: 'medium',
      proof: { failure: expect.stringContaining('expected 7 to be 10') },
    });
  });

  test('a draft whose test passes on the bug is sent back with the problem', async () => {
    const weakTest = good.test.replace('expect(bonus(5)).toBe(10)', 'expect(typeof bonus).toBe(\'function\')');
    const { draft, prompts } = drafter({ ...good, test: weakTest }, good);
    await makePuzzle(meta, draft);
    expect(prompts).toHaveLength(2);
    expect(prompts[1]).toContain('the test passes on the buggy code');
  });

  test('a draft with the wrong shape is sent back too', async () => {
    const { draft, prompts } = drafter({ title: 'oops' }, good);
    await makePuzzle(meta, draft);
    expect(prompts[1]).toMatch(/answer/);
  });

  test('a draft without exactly two leads is sent back', async () => {
    const { draft, prompts } = drafter({ ...good, leads: ['only one'] }, good);
    await makePuzzle(meta, draft);
    expect(prompts[1]).toMatch(/leads/);
  });

  test('the prompt lists recent cases with their buggy line, so the model picks a new topic and a new bug', async () => {
    const { draft, prompts } = drafter(good);
    await makePuzzle(meta, draft, {
      recent: [
        { title: 'Add pagination helper', bug: 'if (page > total) return [];' },
        { title: 'Add a chunking utility', bug: 'for (let i = 0; i <= items.length; i += size) {' },
      ],
    });
    expect(prompts[0]).toContain('- Add pagination helper, bug line: `if (page > total) return [];`');
    expect(prompts[0]).toContain('- Add a chunking utility, bug line: `for (let i = 0; i <= items.length; i += size) {`');
  });

  test('back to back cases are asked for different kinds of bug', async () => {
    const kinds = new Set<string>();
    for (const number of [1, 2, 3, 4, 5]) {
      const { draft, prompts } = drafter(good);
      await makePuzzle({ ...meta, number, date: '2026-11-30' }, draft);
      kinds.add(prompts[0].split('\n')[0]);
    }
    expect(kinds.size).toBe(5);
  });

  test('a hard day asks for a 2 or 3 file pr with the bug in how the files fit together', async () => {
    const { draft, prompts } = drafter(good);
    await makePuzzle({ ...meta, date: '2026-11-27' }, draft).catch(() => {});
    expect(prompts[0]).toContain('2 or 3 files');
    expect(prompts[0]).toContain('how those files fit together');
  });

  test('a hard draft with only one file is sent back', async () => {
    const { draft, prompts } = drafter({ ...good, otherFiles: [] }, { ...good, otherFiles: [] }, { ...good, otherFiles: [] });
    await expect(makePuzzle({ ...meta, date: '2026-11-27' }, draft)).rejects.toThrow('a hard case touches 2 or 3 files');
    expect(prompts).toHaveLength(3);
  });

  test('other days ask for one file and drop any other files a draft sends', async () => {
    const { draft, prompts } = drafter({ ...good, otherFiles: [{ file: 'extra.ts', before: '', after: 'export const x = 1;\n' }] });
    const puzzle = await makePuzzle(meta, draft);
    expect(prompts[0]).toContain('- otherFiles: an empty list.');
    expect(puzzle).not.toHaveProperty('otherFiles');
  });

  test('a draft that repeats a recent title is sent back', async () => {
    const { draft, prompts } = drafter({ ...good, title: 'add PAGINATION helper ' }, good);
    await makePuzzle(meta, draft, { recent: [{ title: 'Add pagination helper' }] });
    expect(prompts).toHaveLength(2);
    expect(prompts[1]).toContain('title "add PAGINATION helper " repeats a recent case');
  });

  test('stops at the deadline instead of starting another draft', async () => {
    const deadline = new AbortController();
    const prompts: string[] = [];
    const draft = async (prompt: string) => {
      prompts.push(prompt);
      deadline.abort(new Error('out of time'));
      return { title: 'oops' };
    };
    await expect(makePuzzle(meta, draft, { signal: deadline.signal })).rejects.toThrow('out of time');
    expect(prompts).toHaveLength(1);
  });

  test('it gives up after three bad drafts', async () => {
    const bad = { ...good, answer: { line: 2, reason: 'bug' } };
    const { draft } = drafter(bad, bad, bad);
    await expect(makePuzzle(meta, draft)).rejects.toThrow('answer line 2 is not an added line');
  });

  test('logs each rejected draft with its attempt and problems, then the proven puzzle', async () => {
    const warn = vi.spyOn(log, 'warn');
    const info = vi.spyOn(log, 'info');
    const { draft } = drafter({ title: 'oops' }, good);
    await makePuzzle(meta, draft);
    expect(warn).toHaveBeenCalledWith({ date: meta.date, attempt: 1, problems: expect.arrayContaining([expect.stringMatching(/answer/)]) }, 'draft rejected');
    expect(info).toHaveBeenCalledWith({ date: meta.date, attempt: 2, line: 1, reason: 'bug' }, 'puzzle proven');
  });
});
