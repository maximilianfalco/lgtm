import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Puzzle } from './puzzle';
import { MemoryPuzzles, PostgresPuzzles, puzzleStore, type PuzzleStore } from './store';

const pgUrl = process.env.TEST_DATABASE_URL;
const stores: [string, () => PuzzleStore][] = [
  ['MemoryPuzzles', () => new MemoryPuzzles()],
  ...(pgUrl ? [['PostgresPuzzles', () => new PostgresPuzzles(pgUrl)] as [string, () => PuzzleStore]] : []),
];

const make = (date: string, number: number): Puzzle => ({
  number,
  date,
  language: 'typescript',
  difficulty: 'easy',
  title: `Case ${number}`,
  description: 'Adds a helper.',
  file: 'src/bonus.ts',
  before: 'export const a = 1;\n',
  after: 'export const a = 2;\n',
  fixed: 'export const a = 1;\n',
  test: "test('a', () => {});\n",
  answer: { line: 1, reason: 'bug' },
  comment: 'this changed a.',
  leads: ['Look at a.', 'What should a be?'],
  proof: { failure: 'expected 2 to be 1' },
});

describe.each(stores)('%s', (_name, makeStore) => {
  const base = 10_000 + Math.floor(Math.random() * 1_000_000);
  const day = (n: number) => `2099-0${1 + (base % 9)}-${String(10 + n).padStart(2, '0')}`;

  test('saves a puzzle and reads it back the same', async () => {
    const store = makeStore();
    const puzzle = make(day(1), base + 1);
    await store.save(puzzle);
    expect(await store.forDate(day(1))).toEqual(puzzle);
  });

  test('keeps the other files of a multi-file case, in order', async () => {
    const store = makeStore();
    const otherFiles = [
      { file: 'api/users.ts', before: 'export const a = 1;\n', after: 'export const user = { userId: 1 };\n' },
      { file: 'web/profile.ts', before: '', after: "import { user } from '../api/users';\n" },
    ];
    const puzzle = { ...make(day(10), base + 10), otherFiles };
    await store.save(puzzle);
    expect(await store.forDate(day(10))).toEqual(puzzle);
    expect((await store.forNumber(base + 10))?.otherFiles).toEqual(otherFiles);
  });

  test('has nothing for a day without a puzzle', async () => {
    expect(await makeStore().forDate('2099-12-31')).toBeUndefined();
  });

  test('lists newest first', async () => {
    const store = makeStore();
    await store.save(make(day(2), base + 2));
    await store.save(make(day(3), base + 3));
    const dates = (await store.all()).map(p => p.date);
    expect(dates.indexOf(day(3))).toBeLessThan(dates.indexOf(day(2)));
  });

  test('refuses a second puzzle for the same day', async () => {
    const store = makeStore();
    await store.save(make(day(4), base + 4));
    await expect(store.save({ ...make(day(4), base + 4), title: 'Other' })).rejects.toThrow();
  });

  test('summaries are the list fields only, newest first, up to a date', async () => {
    const store = makeStore();
    await store.save(make(day(6), base + 6));
    await store.save(make(day(7), base + 7));
    await store.save(make(day(8), base + 8));
    const listed = (await store.summaries(day(7))).filter(c => [day(6), day(7), day(8)].includes(c.date));
    expect(listed).toEqual([
      { number: base + 7, date: day(7), title: `Case ${base + 7}`, difficulty: 'easy', language: 'typescript' },
      { number: base + 6, date: day(6), title: `Case ${base + 6}`, difficulty: 'easy', language: 'typescript' },
    ]);
  });

  test('finds a case by number', async () => {
    const store = makeStore();
    await store.save(make(day(9), base + 9));
    expect((await store.forNumber(base + 9))?.date).toBe(day(9));
    expect(await store.forNumber(-1)).toBeUndefined();
  });

  test('with replace, swaps the day for the new puzzle', async () => {
    const store = makeStore();
    await store.save(make(day(5), base + 5));
    await store.save({ ...make(day(5), base + 5), title: 'New one' }, { replace: true });
    expect((await store.forDate(day(5)))?.title).toBe('New one');
  });
});

describe('puzzleStore', () => {
  afterEach(() => vi.unstubAllEnvs());

  test('uses Postgres when DATABASE_URL is set', () => {
    vi.stubEnv('DATABASE_URL', 'postgresql://u:p@localhost:5432/db');
    expect(puzzleStore()).toBeInstanceOf(PostgresPuzzles);
  });

  test('says how to start the local db without DATABASE_URL', () => {
    vi.stubEnv('DATABASE_URL', '');
    expect(() => puzzleStore()).toThrow('DATABASE_URL is not set. Locally, run npm run db:up');
  });
});
