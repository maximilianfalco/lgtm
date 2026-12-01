import { randomUUID } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { PostgresAccounts } from '@/account/store';
import { FileStore, MemoryStore, PostgresStore, defaultStore, type Player, type TimesStore } from './store';

const pgUrl = process.env.TEST_DATABASE_URL;
const stores: [string, () => TimesStore][] = [
  ['MemoryStore', () => new MemoryStore()],
  ['FileStore', () => new FileStore(join(mkdtempSync(join(tmpdir(), 'lgtm-store-')), 'times.json'))],
  ...(pgUrl ? [['PostgresStore', () => new PostgresStore(pgUrl)] as [string, () => TimesStore]] : []),
];

const entry = { timeMs: 4200, tries: 1, solved: true };

async function makePlayer(name: string): Promise<Player> {
  const username = `p${randomUUID().slice(0, 12)}`;
  if (name !== 'PostgresStore') return { id: randomUUID(), username };
  return (await new PostgresAccounts(pgUrl!).createUser(username, 'hash'))!;
}

describe.each(stores)('%s', (name, make) => {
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

  test('a player gets one time per day, whichever token they use, and it lists with their name', async () => {
    const store = make();
    const player = await makePlayer(name);
    const [a, b] = [randomUUID(), randomUUID()];
    expect(await store.add(date, a, entry, player)).toBe(true);
    expect(await store.add(date, b, entry, player)).toBe(false);
    expect((await store.list(date))[a]).toEqual({ ...entry, username: player.username });
    expect((await store.list(date))[b]).toBeUndefined();
  });

  test("ownedId finds the token id of the player's time for a day, and nothing for anyone else", async () => {
    const store = make();
    const [player, other] = [await makePlayer(name), await makePlayer(name)];
    const id = randomUUID();
    await store.add(date, id, entry, player);
    expect(await store.ownedId(date, player)).toBe(id);
    expect(await store.ownedId(date, other)).toBeUndefined();
  });

  test('claim hands an anonymous time to a player, once, and not when they already have that day', async () => {
    const store = make();
    const [player, other] = [await makePlayer(name), await makePlayer(name)];
    const [anon, second] = [randomUUID(), randomUUID()];
    await store.add(date, anon, entry);
    await store.add(date, second, entry);
    expect(await store.claim(date, anon, player)).toBe(true);
    expect((await store.list(date))[anon]).toEqual({ ...entry, username: player.username });
    expect(await store.claim(date, anon, other)).toBe(false);
    expect(await store.claim(date, second, player)).toBe(false);
    expect(await store.claim(date, randomUUID(), other)).toBe(false);
    expect((await store.list(date))[second]).toEqual(entry);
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
