import { parseArgs } from 'node:util';
import { log } from '../../src/log/log';
import { puzzleStore } from '../../src/puzzle/store';
import { todayUtc } from '../../src/puzzle/today';
import { ensureUpcoming } from './daily';
import { sandboxRunner } from '../proof/sandbox';
import { makeAndSave } from './save';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { model: { type: 'string' }, replace: { type: 'boolean' }, upcoming: { type: 'boolean' }, sandbox: { type: 'boolean' } },
});
const date = positionals[0] ?? todayUtc();
const options = { ...(values.model && { model: values.model }), replace: values.replace ?? false, ...(values.sandbox && { run: sandboxRunner }) };

// The db pool keeps node alive, so each path exits on its own.
try {
  if (values.upcoming) {
    const { failed } = await ensureUpcoming({ store: puzzleStore(), today: todayUtc(), make: day => makeAndSave(day, options) });
    process.exit(failed.length ? 1 : 0);
  }
  await makeAndSave(date, options);
  process.exit(0);
} catch (error) {
  log.error({ err: error, date }, 'make-puzzle failed');
  process.exit(1);
}
