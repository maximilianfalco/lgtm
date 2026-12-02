import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { emptySave, updateSettings } from '@/storage/save';
import { MemoryAccounts, PostgresAccounts, accountStore, type AccountStore } from './store';

const pgUrl = process.env.TEST_DATABASE_URL;
const stores: [string, () => AccountStore][] = [
  ['MemoryAccounts', () => new MemoryAccounts()],
  ...(pgUrl ? [['PostgresAccounts', () => new PostgresAccounts(pgUrl)] as [string, () => AccountStore]] : []),
];

const now = new Date('2026-12-02T12:00:00Z');
const later = new Date('2026-12-03T12:00:00Z');
const name = () => `u${randomUUID().slice(0, 12)}`;

describe.each(stores)('%s', (_name, makeStore) => {
  test('a username can only be taken once', async () => {
    const store = makeStore();
    const username = name();
    const user = await store.createUser(username, 'hash');
    expect(user).toEqual({ id: expect.any(String), username });
    expect(await store.createUser(username, 'other')).toBeNull();
    expect(await store.findUser(username)).toEqual({ ...user, passwordHash: 'hash' });
    expect(await store.findUser(name())).toBeUndefined();
  });

  test('a session finds its user until it expires or is removed', async () => {
    const store = makeStore();
    const user = (await store.createUser(name(), 'hash'))!;
    const id = randomUUID();
    await store.addSession(id, user.id, later);
    expect(await store.sessionUser(id, now)).toEqual(user);
    expect(await store.sessionUser(id, later)).toBeUndefined();
    await store.removeSession(id);
    expect(await store.sessionUser(id, now)).toBeUndefined();
    await expect(store.removeSession(id)).resolves.toBeUndefined();
  });

  test('progress saves only on top of the version it was read at', async () => {
    const store = makeStore();
    const user = (await store.createUser(name(), 'hash'))!;
    expect(await store.progress(user.id)).toBeUndefined();
    expect(await store.saveProgress(user.id, emptySave(), undefined)).toBe(true);
    expect(await store.saveProgress(user.id, emptySave(), undefined)).toBe(false);
    const first = (await store.progress(user.id))!;
    const dark = updateSettings(emptySave(), { theme: 'dark' });
    expect(await store.saveProgress(user.id, dark, first.version)).toBe(true);
    expect(await store.saveProgress(user.id, emptySave(), first.version)).toBe(false);
    expect((await store.progress(user.id))?.save).toEqual(dark);
  });
});

describe('accountStore', () => {
  afterEach(() => vi.unstubAllEnvs());

  test('uses Postgres when DATABASE_URL is set', () => {
    vi.stubEnv('DATABASE_URL', 'postgresql://u:p@localhost:5432/db');
    expect(accountStore()).toBeInstanceOf(PostgresAccounts);
  });

  test('keeps accounts in memory for local dev without a database, and refuses that in production', () => {
    vi.stubEnv('DATABASE_URL', '');
    expect(accountStore()).toBeInstanceOf(MemoryAccounts);
    expect(accountStore()).toBe(accountStore());
    vi.stubEnv('NODE_ENV', 'production');
    expect(() => accountStore()).toThrow('DATABASE_URL is not set');
  });
});
