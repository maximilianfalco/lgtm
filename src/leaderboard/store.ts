import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { prismaFor } from '@/db/client';
import type { Entry } from './percentile';

/** Times per case, keyed by the open token's id. `add` returns false when that id already has a time. */
export interface TimesStore {
  add(date: string, id: string, entry: Entry): Promise<boolean>;
  list(date: string): Promise<Record<string, Entry>>;
}

type Data = Record<string, Record<string, Entry>>;

export class MemoryStore implements TimesStore {
  private data: Data = {};

  async add(date: string, id: string, entry: Entry) {
    const day = (this.data[date] ??= {});
    if (day[id]) return false;
    day[id] = entry;
    return true;
  }

  async list(date: string) {
    return { ...this.data[date] };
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

  async add(date: string, id: string, entry: Entry) {
    const data = await this.read();
    const day = (data[date] ??= {});
    if (day[id]) return false;
    day[id] = entry;
    await mkdir(dirname(this.file), { recursive: true });
    await writeFile(this.file, JSON.stringify(data));
    return true;
  }

  async list(date: string) {
    return { ...(await this.read())[date] };
  }
}

/** Supabase Postgres through Prisma. The (date, token_id) key turns a second add into a skipped row. */
export class PostgresStore implements TimesStore {
  constructor(private url: string) {}

  async add(date: string, id: string, entry: Entry) {
    const { count } = await prismaFor(this.url).time.createMany({ data: [{ date, tokenId: id, ...entry }], skipDuplicates: true });
    return count === 1;
  }

  async list(date: string) {
    const rows = await prismaFor(this.url).time.findMany({ where: { date }, select: { tokenId: true, timeMs: true, tries: true, solved: true } });
    return Object.fromEntries(rows.map(({ tokenId, ...entry }) => [tokenId, entry]));
  }
}

export function defaultStore(): TimesStore {
  const url = process.env.DATABASE_URL;
  if (url) return new PostgresStore(url);
  if (process.env.NODE_ENV === 'production') throw new Error('DATABASE_URL is not set');
  return new FileStore(join(process.env.LGTM_DATA_DIR ?? join(process.cwd(), '.data'), 'times.json'));
}
