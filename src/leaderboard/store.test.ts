import { randomUUID } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { FileStore, MemoryStore, PostgresStore, defaultStore, type TimesStore } from './store';

const pgUrl = process.env.TEST_DATABASE_URL;
const stores: [string, () => TimesStore][] = [
  ['MemoryStore', () => new MemoryStore()],
  ['FileStore', () => new FileStore(join(mkdtempSync(join(tmpdir(), 'lgtm-store-')), 'times.json'))],
  ...(pgUrl ? [['PostgresStore', () => new PostgresStore(pgUrl)] as [string, () => TimesStore]] : []),
];

const entry = { timeMs: 4200, tries: 1, solved: true };

describe.each(stores)('%s', (_name, make) => {
  const date = `2099-01-${String(1 + Math.floor(Math.random() * 28)).padStart(2, '0')}`;

  test('keeps the first time for a token and refuses a second', async () => {
    const store = make();
    const id = randomUUID();
    expect(await store.add(date, id, entry)).toBe(true);
    expect(await store.add(date, id, { ...entry, timeMs: 1 })).toBe(false);
    expect((await store.list(date))[id]).toEqual(entry);
  });

  test('lists one day only, keyed by token id', async () => {
    const store = make();
    const [a, b, other] = [randomUUID(), randomUUID(), randomUUID()];
    await store.add(date, a, entry);
    await store.add(date, b, { timeMs: 9000, tries: 3, solved: false });
    await store.add('2099-02-01', other, entry);
    const day = await store.list(date);
    expect(day[a]).toEqual(entry);
    expect(day[b]).toEqual({ timeMs: 9000, tries: 3, solved: false });
    expect(day[other]).toBeUndefined();
  });
});

describe('defaultStore', () => {
  afterEach(() => vi.unstubAllEnvs());

  test('uses Postgres when DATABASE_URL is set', () => {
    vi.stubEnv('DATABASE_URL', 'postgresql://u:p@localhost:5432/db');
    expect(defaultStore()).toBeInstanceOf(PostgresStore);
  });

  test('falls back to the dev file without DATABASE_URL', () => {
    vi.stubEnv('DATABASE_URL', '');
    expect(defaultStore()).toBeInstanceOf(FileStore);
  });

  test('refuses to run production on the dev file', () => {
    vi.stubEnv('DATABASE_URL', '');
    vi.stubEnv('NODE_ENV', 'production');
    expect(() => defaultStore()).toThrow('DATABASE_URL is not set');
  });
});
