import type { Command } from 'commander';
import { puzzleStore } from '../../../src/puzzle/store';
import { todayUtc } from '../../../src/puzzle/today';
import { pageChecks, runPageChecks } from '../lib/pages';
import { dim, formatTable, mark, ok, verdict } from '../lib/print';
import { playRound } from '../lib/round';
import { startScratchServer, withServer } from '../lib/server';

const URL_HELP = 'a running lgtm server. Left out, a scratch server starts on a free port and stops after';
const short = (body: unknown) => {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return text && text.length > 90 ? `${text.slice(0, 87)}...` : (text ?? '');
};

export function registerApp(program: Command) {
  program
    .command('serve')
    .description('Start next dev from source on a free port with its own scratch database, print its url, then stop it.')
    .option('--port <n>', 'port to use')
    .option('--keep', 'leave it running')
    .action(async (options: { port?: string; keep?: boolean }) => {
      const server = await startScratchServer({ port: options.port ? Number(options.port) : undefined });
      console.log(
        formatTable(['what', 'value'], [
          ['url', server.url],
          ['pid', String(server.pid)],
          ['database', server.database],
          ['log', server.logFile],
        ]),
      );
      if (options.keep) {
        server.keep();
        console.log(`\n${ok('running')} ${dim(`stop it with: kill -- -${server.pid}, then drop ${server.database}`)}`);
      } else {
        await server.stop();
        console.log(`\n${ok('answered, then stopped')}`);
      }
      process.exit(0);
    });

  program
    .command('pages')
    .description("Fetch every page and the stats API, and check each status code and the text it should show for today's puzzles.")
    .option('--url <url>', URL_HELP)
    .action(async (options: { url?: string }) => {
      const checks = pageChecks({ puzzles: await puzzleStore().all(), today: todayUtc() });
      const rows = await withServer(options.url, base => runPageChecks({ checks, fetch, base }));
      console.log(
        formatTable(
          ['path', 'want', 'got', 'expects text', 'result'],
          rows.map(r => [r.path, String(r.status), r.error ?? String(r.got), r.text ? `${r.found ? '' : 'MISSING '}${r.text}` : dim('none'), mark(r.pass)]),
        ),
      );
      const failed = rows.filter(r => !r.pass).length;
      console.log(verdict(failed, 'pages'));
      process.exit(failed ? 1 : 0);
    });

  program
    .command('round')
    .description('Play a daily case over the leaderboard API (open, result, resend, stats) and try the calls a cheater would.')
    .option('--url <url>', URL_HELP)
    .option('--solvers <n>', 'finished games to seed first, 10 or more shows a percentile', '10')
    .action(async (options: { url?: string; solvers: string }) => {
      const round = await withServer(options.url, base =>
        playRound({ fetch, base, today: todayUtc(), solvers: Number(options.solvers) }),
      );
      console.log(
        formatTable(['step', 'want', 'got', 'body', 'result'], round.steps.map(s => [s.name, String(s.want), String(s.got), short(s.body), mark(s.pass)])),
      );
      console.log(verdict(round.steps.filter(s => !s.pass).length, 'steps'));
      process.exit(round.code);
    });
}
