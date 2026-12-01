import { spawn } from 'node:child_process';
import { ensureUpcoming } from '../../scripts/make-puzzle/daily';
import { makeAndSave } from '../../scripts/make-puzzle/save';
import { log } from '../../src/log/log';
import { puzzleStore } from '../../src/puzzle/store';
import { todayUtc } from '../../src/puzzle/today';
import { firstFreePort } from './lib/port';

const port = process.env.PORT ? Number(process.env.PORT) : await firstFreePort(3000);
const child = spawn('next', ['dev', '--turbopack', '-p', String(port), ...process.argv.slice(2)], { stdio: 'inherit' });
child.on('exit', code => process.exit(code ?? 0));

// The dev stand-in for the daily schedule. Tomorrow's case is made a day early, so hourly is plenty.
const HOUR = 3_600_000;
let running = false;
async function makeUpcoming() {
  if (running) return;
  running = true;
  try {
    const { made } = await ensureUpcoming({ store: puzzleStore(), today: todayUtc(), make: date => makeAndSave(date) });
    if (made.length) log.info({ made }, 'daily puzzles made');
  } catch (error) {
    log.error({ err: error }, 'daily puzzle job failed');
  } finally {
    running = false;
  }
}
void makeUpcoming();
setInterval(makeUpcoming, HOUR).unref();
