import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { prismaFor } from '@/db/client';
import { Prisma } from '@/generated/prisma/client';
import type { Entry } from './percentile';

export type Player = { id: string; username: string };
export type Stored = Entry & { username?: string };

/** Times per case, keyed by open token id. A token or a player gets one time a day, and `claim` names an anonymous time. */
export interface TimesStore {
  add(date: string, id: string, entry: Entry, player?: Player): Promise<boolean>;
  list(date: string): Promise<Record<string, Stored>>;
  claim(date: string, id: string, player: Player): Promise<boolean>;
  ownedId(date: string, player: Player): Promise<string | undefined>;
}

type Row = Entry & { player?: Player };
type Data = Record<string, Record<string, Row>>;

const owns = (day: Record<string, Row>, player: Player) => Object.values(day).some(r => r.player?.id === player.id);

function addTo(data: Data, date: string, id: string, entry: Entry, player?: Player) {
  const day = (data[date] ??= {});
  if (day[id] || (player && owns(day, player))) return false;
  day[id] = player ? { ...entry, player } : entry;
  return true;
}

const ownedIn = (day: Record<string, Row> = {}, player: Player) => Object.entries(day).find(([, r]) => r.player?.id === player.id)?.[0];

function claimIn(data: Data, date: string, id: string, player: Player) {
  const day = data[date] ?? {};
  if (!day[id] || day[id].player || owns(day, player)) return false;
  day[id] = { ...day[id], player };
  return true;
}

const listed = (day: Record<string, Row> = {}) =>
  Object.fromEntries(Object.entries(day).map(([id, { player, ...entry }]) => [id, player ? { ...entry, username: player.username } : entry]));

export class MemoryStore implements TimesStore {
  private data: Data = {};

  async add(date: string, id: string, entry: Entry, player?: Player) {
    return addTo(this.data, date, id, entry, player);
  }

  async list(date: string) {
    return listed(this.data[date]);
  }

  async claim(date: string, id: string, player: Player) {
    return claimIn(this.data, date, id, player);
  }

  async ownedId(date: string, player: Player) {
    return ownedIn(this.data[date], player);
  }
}

// Dev only: one JSON file, no locking. A hosted store replaces this before deploy.
export class FileStore implements TimesStore {
  constructor(private file: string) {}

  private async read(): Promise<Data> {
    try {
      return JSON.parse(await readFile(this.file, 'utf8'));
    } catch {
      return {};
    }
  }

  private async change(apply: (data: Data) => boolean) {
    const data = await this.read();
    if (!apply(data)) return false;
    await mkdir(dirname(this.file), { recursive: true });
    await writeFile(this.file, JSON.stringify(data));
    return true;
  }

  async add(date: string, id: string, entry: Entry, player?: Player) {
    return this.change(data => addTo(data, date, id, entry, player));
  }

  async list(date: string) {
    return listed((await this.read())[date]);
  }

  async claim(date: string, id: string, player: Player) {
    return this.change(data => claimIn(data, date, id, player));
  }

  async ownedId(date: string, player: Player) {
    return ownedIn((await this.read())[date], player);
  }
}

const isConflict = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

/** Postgres through Prisma. The (date, token_id) and (date, user_id) keys turn a second add into a skipped row. */
export class PostgresStore implements TimesStore {
  constructor(private url: string) {}

  async add(date: string, id: string, entry: Entry, player?: Player) {
    const { count } = await prismaFor(this.url).time.createMany({ data: [{ date, tokenId: id, userId: player?.id, ...entry }], skipDuplicates: true });
    return count === 1;
  }

  async list(date: string) {
    const rows = await prismaFor(this.url).time.findMany({
      where: { date },
      select: { tokenId: true, timeMs: true, tries: true, solved: true, user: { select: { username: true } } },
    });
    return Object.fromEntries(rows.map(({ tokenId, user, ...entry }) => [tokenId, user ? { ...entry, username: user.username } : entry]));
  }

  async claim(date: string, id: string, player: Player) {
    try {
      const { count } = await prismaFor(this.url).time.updateMany({ where: { date, tokenId: id, userId: null }, data: { userId: player.id } });
      return count === 1;
    } catch (error) {
      if (isConflict(error)) return false;
      throw error;
    }
  }

  async ownedId(date: string, player: Player) {
    return (await prismaFor(this.url).time.findUnique({ where: { date_userId: { date, userId: player.id } }, select: { tokenId: true } }))?.tokenId;
  }
}

export function defaultStore(): TimesStore {
  const url = process.env.DATABASE_URL;
  if (url) return new PostgresStore(url);
  if (process.env.NODE_ENV === 'production') throw new Error('DATABASE_URL is not set');
  return new FileStore(join(process.env.LGTM_DATA_DIR ?? join(process.cwd(), '.data'), 'times.json'));
}
