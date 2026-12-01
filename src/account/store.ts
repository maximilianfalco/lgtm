import { randomUUID } from 'node:crypto';
import { prismaFor } from '@/db/client';
import { Prisma } from '@/generated/prisma/client';
import type { Save } from '@/storage/save';

export type User = { id: string; username: string };
export type StoredProgress = { save: unknown; version: number };

/** Accounts, sessions and synced saves. `createUser` is null for a taken name, and `saveProgress` is false
 *  when the stored version moved on since it was read (undefined means no save yet). */
export interface AccountStore {
  createUser(username: string, passwordHash: string): Promise<User | null>;
  findUser(username: string): Promise<(User & { passwordHash: string }) | undefined>;
  addSession(id: string, userId: string, expiresAt: Date): Promise<void>;
  sessionUser(id: string, now: Date): Promise<User | undefined>;
  removeSession(id: string): Promise<void>;
  progress(userId: string): Promise<StoredProgress | undefined>;
  saveProgress(userId: string, save: Save, version: number | undefined): Promise<boolean>;
}

export class MemoryAccounts implements AccountStore {
  private users = new Map<string, User & { passwordHash: string }>();
  private sessions = new Map<string, { userId: string; expiresAt: Date }>();
  private saves = new Map<string, StoredProgress>();

  async createUser(username: string, passwordHash: string) {
    if (this.users.has(username)) return null;
    const user = { id: randomUUID(), username };
    this.users.set(username, { ...user, passwordHash });
    return user;
  }

  async findUser(username: string) {
    const user = this.users.get(username);
    return user && { ...user };
  }

  async addSession(id: string, userId: string, expiresAt: Date) {
    this.sessions.set(id, { userId, expiresAt });
  }

  async sessionUser(id: string, now: Date) {
    const session = this.sessions.get(id);
    if (!session || session.expiresAt <= now) return undefined;
    const user = [...this.users.values()].find(u => u.id === session.userId);
    return user && { id: user.id, username: user.username };
  }

  async removeSession(id: string) {
    this.sessions.delete(id);
  }

  async progress(userId: string) {
    return this.saves.get(userId);
  }

  async saveProgress(userId: string, save: Save, version: number | undefined) {
    if (this.saves.get(userId)?.version !== version) return false;
    this.saves.set(userId, { save, version: (version ?? 0) + 1 });
    return true;
  }
}

const isConflict = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

export class PostgresAccounts implements AccountStore {
  constructor(private url: string) {}

  private get db() {
    return prismaFor(this.url);
  }

  async createUser(username: string, passwordHash: string) {
    try {
      return await this.db.user.create({ data: { username, passwordHash }, select: { id: true, username: true } });
    } catch (error) {
      if (isConflict(error)) return null;
      throw error;
    }
  }

  async findUser(username: string) {
    return (await this.db.user.findUnique({ where: { username }, select: { id: true, username: true, passwordHash: true } })) ?? undefined;
  }

  async addSession(id: string, userId: string, expiresAt: Date) {
    await this.db.session.create({ data: { id, userId, expiresAt } });
  }

  async sessionUser(id: string, now: Date) {
    const session = await this.db.session.findUnique({ where: { id }, select: { expiresAt: true, user: { select: { id: true, username: true } } } });
    return session && session.expiresAt > now ? session.user : undefined;
  }

  async removeSession(id: string) {
    await this.db.session.deleteMany({ where: { id } });
  }

  async progress(userId: string) {
    return (await this.db.progress.findUnique({ where: { userId }, select: { save: true, version: true } })) ?? undefined;
  }

  async saveProgress(userId: string, save: Save, version: number | undefined) {
    const data = save as unknown as Prisma.InputJsonValue;
    if (version !== undefined) {
      const { count } = await this.db.progress.updateMany({ where: { userId, version }, data: { save: data, version: { increment: 1 } } });
      return count === 1;
    }
    try {
      await this.db.progress.create({ data: { userId, save: data } });
      return true;
    } catch (error) {
      if (isConflict(error)) return false;
      throw error;
    }
  }
}

let devAccounts: MemoryAccounts | undefined;

// Without a database, local dev keeps accounts in memory until the server restarts.
export function accountStore(): AccountStore {
  const url = process.env.DATABASE_URL;
  if (url) return new PostgresAccounts(url);
  if (process.env.NODE_ENV === 'production') throw new Error('DATABASE_URL is not set');
  return (devAccounts ??= new MemoryAccounts());
}
