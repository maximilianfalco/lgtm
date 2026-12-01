import { randomUUID } from 'node:crypto';
import type { Command } from 'commander';
import { REPO_ROOT } from '../lib/paths';
import { firstFreePort } from '../lib/port';
import { bad, dim, formatTable, mark, verdict } from '../lib/print';
import { run, type RunResult } from '../lib/run';

const IMAGE = 'postgres:17-alpine';
const tail = (r: RunResult) => `${r.stdout}\n${r.stderr}`.trim().split('\n').slice(-15).join('\n');

export function registerDbtest(program: Command) {
  program
    .command('dbtest')
    .description('Start a throwaway Postgres in Docker, apply the Prisma migrations, run the times and puzzle store tests on it, check RLS, then remove it.')
    .option('--keep', 'leave the container running and print its url')
    .action(async (options: { keep?: boolean }) => {
      const name = `lgtm-dbtest-${randomUUID().slice(0, 8)}`;
      const port = await firstFreePort(55432);
      const url = `postgresql://postgres:lgtm@localhost:${port}/lgtm`;
      const rows: string[][] = [];
      const step = async (label: string, cmd: string, args: string[], env: Record<string, string> = {}) => {
        const result = await run(cmd, args, REPO_ROOT, env);
        rows.push([label, mark(result.code === 0), `${result.ms}ms`]);
        if (result.code !== 0) console.log(`${bad(label)}\n${dim(tail(result))}`);
        return result;
      };

      const started = await step('start postgres', 'docker', ['run', '-d', '--rm', '--name', name, '-e', 'POSTGRES_PASSWORD=lgtm', '-e', 'POSTGRES_DB=lgtm', '-p', `${port}:5432`, IMAGE]);
      try {
        if (started.code !== 0) return;
        let ready = false;
        for (let i = 0; i < 60 && !ready; i++) {
          ready = (await run('docker', ['exec', name, 'pg_isready', '-U', 'postgres', '-d', 'lgtm'], REPO_ROOT)).code === 0;
          if (!ready) await new Promise(resolve => setTimeout(resolve, 500));
        }
        rows.push(['ready', mark(ready), '']);
        if (!ready) return;
        if ((await step('migrate deploy', 'npx', ['prisma', 'migrate', 'deploy'], { DIRECT_URL: url, DATABASE_URL: url })).code !== 0) return;
        await step('store tests', 'npx', ['vitest', 'run', 'src/leaderboard/store.test.ts', 'src/puzzle/store.test.ts'], { TEST_DATABASE_URL: url });
        for (const table of ['times', 'puzzles']) {
          const rls = await run('docker', ['exec', name, 'psql', '-U', 'postgres', '-d', 'lgtm', '-tAc', `select relrowsecurity from pg_class where relname = '${table}'`], REPO_ROOT);
          rows.push([`rls on ${table}`, mark(rls.stdout.trim() === 't'), '']);
        }
      } finally {
        console.log(formatTable(['step', 'status', 'time'], rows));
        const failed = rows.filter(row => row[1].includes('fail')).length;
        console.log(verdict(failed, 'steps'));
        if (options.keep && started.code === 0) console.log(dim(`kept: ${url}  (stop with: docker rm -f ${name})`));
        else if (started.code === 0) await run('docker', ['rm', '-f', name], REPO_ROOT);
        process.exitCode = failed ? 1 : 0;
      }
    });
}
