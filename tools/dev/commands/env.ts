import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Command } from 'commander';
import { puzzleStore } from '../../../src/puzzle/store';
import { todayUtc } from '../../../src/puzzle/today';
import { puzzleCoverage } from '../lib/coverage';
import { REPO_ROOT } from '../lib/paths';
import { bad, dim, formatTable, ok, warn } from '../lib/print';
import { run } from '../lib/run';

const KEYS = ['DATABASE_URL', 'DIRECT_URL', 'LGTM_SECRET', 'OPENAI_API_KEY', 'LGTM_MODEL', 'NEXT_PUBLIC_POSTHOG_KEY'];
const ENV_FILES = ['.env', '.env.local'];

// Only key names are read from the env files, never values, so nothing secret reaches the output.
function keyState(key: string) {
  if (process.env[key]) return ok('set in the shell');
  const file = ENV_FILES.find(name => {
    const path = join(REPO_ROOT, name);
    return existsSync(path) && new RegExp(`^${key}=.+`, 'm').test(readFileSync(path, 'utf8'));
  });
  return file ? ok(`set in ${file}`) : dim('not set');
}

async function portOwner(port: number) {
  const pid = (await run('lsof', ['-tiTCP:' + port, '-sTCP:LISTEN'], REPO_ROOT)).stdout.trim().split('\n')[0];
  if (!pid) return dim('free');
  const cwd = (await run('lsof', ['-a', '-p', pid, '-d', 'cwd', '-Fn'], REPO_ROOT)).stdout.match(/^n(.+)$/m)?.[1] ?? '?';
  return cwd.replace(/\/$/, '') === REPO_ROOT.replace(/\/$/, '') ? ok(`lgtm (pid ${pid})`) : warn(`another app: ${cwd} (pid ${pid})`);
}

async function localDb() {
  const running = (await run('docker', ['compose', 'ps', '--status', 'running', '-q', 'db'], REPO_ROOT)).stdout.trim();
  return running ? ok('running on :5442') : warn('stopped (npm run db:up)');
}

function timesState() {
  const file = join(process.env.LGTM_DATA_DIR ?? join(REPO_ROOT, '.data'), 'times.json');
  if (!existsSync(file)) return dim('no times yet');
  const data = JSON.parse(readFileSync(file, 'utf8')) as Record<string, object>;
  return Object.entries(data).map(([date, times]) => `${date}: ${Object.keys(times).length}`).join(', ') || dim('empty');
}

export function registerEnv(program: Command) {
  program
    .command('env')
    .description('Show the tools, the UTC day, which puzzles are ready, the env keys (names only), port 3000, the local db and the file store.')
    .option('--days <n>', 'how many days of puzzles to look ahead', '7')
    .action(async (options: { days: string }) => {
      const today = todayUtc();
      const npmVersion = (await run('npm', ['--version'], REPO_ROOT)).stdout.trim();
      const local = new Date().toLocaleDateString('en-CA');
      console.log(
        formatTable(['what', 'value'], [
          ['node', process.version],
          ['npm', npmVersion],
          ['today (UTC)', today],
          ['local date', local === today ? local : warn(`${local}, not the case day. The game uses UTC`)],
          ...KEYS.map(key => [key, keyState(key)]),
          ['port 3000', await portOwner(3000)],
          ['local db', await localDb()],
          ['file store', timesState()],
        ]),
      );
      const dates = new Set((await puzzleStore().all()).map(p => p.date));
      const rows = puzzleCoverage({ today, days: Number(options.days), dates });
      console.log(`\n${formatTable(['date', 'difficulty', 'puzzle'], rows.map(r => [r.date, r.difficulty, r.ready ? ok('ready') : bad('missing')]))}`);
      if (!rows[0].ready) console.log(`\n${bad(`no puzzle for today (${today}), so /case shows "Today's case did not arrive." npm run dev makes it`)}`);
      process.exit(0);
    });
}
