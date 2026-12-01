import { spawn } from 'node:child_process';
import { mkdtempSync, openSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { prismaFor } from '../../../src/db/client';
import { PostgresPuzzles } from '../../../src/puzzle/store';
import { REPO_ROOT } from './paths';
import { run } from './run';

// Its own build folder, listed in tsconfig's include so Next never rewrites tsconfig.json.
export const SCRATCH_DIST_DIR = '.next/lgtm-dev';

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address() as { port: number };
      server.close(() => resolve(port));
    });
    server.on('error', reject);
  });

/** A new database on the local Postgres with the migrations and a copy of the dev db's puzzles, and no times. */
export async function scratchDatabase() {
  const devUrl = process.env.DATABASE_URL;
  if (!devUrl) throw new Error('DATABASE_URL is not set. Run npm run db:up');
  const url = new URL(devUrl);
  if (!['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error(`scratch databases go on the local db only, not ${url.hostname}`);
  const name = `lgtm_scratch_${randomUUID().slice(0, 8)}`;
  await prismaFor(devUrl).$executeRawUnsafe(`CREATE DATABASE "${name}"`);
  url.pathname = `/${name}`;
  const scratchUrl = url.toString();
  const drop = () => prismaFor(devUrl).$executeRawUnsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`).then(() => undefined);
  try {
    const migrated = await run('npx', ['prisma', 'migrate', 'deploy'], REPO_ROOT, { DATABASE_URL: scratchUrl, DIRECT_URL: scratchUrl });
    if (migrated.code !== 0) throw new Error(`migrate deploy failed:\n${migrated.stderr}`);
    const scratch = new PostgresPuzzles(scratchUrl);
    for (const puzzle of await new PostgresPuzzles(devUrl).all()) await scratch.save(puzzle);
  } catch (error) {
    await drop();
    throw error;
  }
  return { url: scratchUrl, name, drop };
}

/** Starts `next dev` from source on a free port on a scratch database, and waits until it answers. `stop` drops the database too. */
export async function startScratchServer({ port, dataDir }: { port?: number; dataDir?: string } = {}) {
  const usePort = port ?? (await freePort());
  const db = await scratchDatabase();
  const data = dataDir ?? mkdtempSync(join(tmpdir(), 'lgtm-dev-data-'));
  // A log file, not a pipe, so a kept server outlives this process.
  const logFile = join(data, 'next.log');
  const out = openSync(logFile, 'a');
  const child = spawn('npx', ['next', 'dev', '--turbopack', '-p', String(usePort)], {
    cwd: REPO_ROOT,
    env: { ...process.env, LGTM_DIST_DIR: SCRATCH_DIST_DIR, LGTM_DATA_DIR: data, DATABASE_URL: db.url, DIRECT_URL: db.url },
    stdio: ['ignore', out, out],
    detached: true,
  });
  const log = () => readFileSync(logFile, 'utf8').trim();

  // Detached gives npx and next one process group, so one kill stops both.
  const stop = async () => {
    try {
      process.kill(-child.pid!, 'SIGTERM');
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 300));
    await db.drop();
  };
  const url = `http://localhost:${usePort}`;
  for (const started = Date.now(); Date.now() - started < 90_000; ) {
    if (child.exitCode !== null) {
      await db.drop();
      throw new Error(`next dev exited early:\n${log()}`);
    }
    try {
      await fetch(`${url}/api/cases/1970-01-01/stats`);
      return { url, port: usePort, pid: child.pid!, dataDir: data, database: db.name, logFile, stop, keep: () => child.unref() };
    } catch {
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }
  await stop();
  throw new Error(`next dev did not answer on ${url} in 90s:\n${log()}`);
}

/** Runs `fn` against `url`, or against a scratch server that is stopped after. */
export async function withServer<T>(url: string | undefined, fn: (url: string) => Promise<T>): Promise<T> {
  if (url) return fn(url.replace(/\/$/, ''));
  const server = await startScratchServer();
  try {
    return await fn(server.url);
  } finally {
    await server.stop();
  }
}
