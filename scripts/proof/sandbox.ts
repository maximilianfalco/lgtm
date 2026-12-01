import { APIError, Sandbox } from '@vercel/sandbox';
import snapshot from '../../configs/proof-snapshot.json';
import { log } from '../../src/log/log';
import type { TestRunner } from './prove';

export const SANDBOX_DIR = '/vercel/sandbox';
const OUTPUT_BYTES = 65_536;

export const cappedCommand = (command: string[]) => ['bash', '-c', `set -o pipefail; "$@" 2>&1 | head -c ${OUTPUT_BYTES}`, 'capped', ...command];

const CLEANUP_MS = 20_000;
const LOGGED_OUTPUT_CHARS = 2000;

const ignoringGone = async (step: () => Promise<unknown>) => {
  try {
    await step();
  } catch (error) {
    if (!(error instanceof APIError && error.response.status === 404)) throw error;
  }
};

export async function dispose(sandbox: Sandbox) {
  const signal = AbortSignal.timeout(CLEANUP_MS);
  try {
    try {
      await ignoringGone(() => sandbox.stop({ signal }));
    } finally {
      await ignoringGone(() => sandbox.delete({ signal }));
    }
  } catch (error) {
    log.warn({ sandbox: sandbox.name, err: error }, 'sandbox cleanup failed');
    throw error;
  }
}

export const sandboxRunner: TestRunner = async ({ files, command }, signal) => {
  const started = Date.now();
  const sandbox = await Sandbox.create({
    source: { type: 'snapshot', snapshotId: snapshot.snapshotId },
    persistent: false,
    networkPolicy: 'deny-all',
    resources: { vcpus: 2 },
    timeout: 3 * 60_000,
    tags: { app: 'lgtm', job: 'proof' },
    signal,
  });
  try {
    await sandbox.writeFiles(Object.entries(files).map(([name, text]) => ({ path: `${SANDBOX_DIR}/${name}`, content: Buffer.from(text) })), { signal });
    const [cmd, ...args] = cappedCommand(command);
    const result = await sandbox.runCommand({ cmd, args, cwd: SANDBOX_DIR, signal });
    const output = await result.stdout({ signal });
    log.info(
      { sandbox: sandbox.name, snapshot: snapshot.snapshotId, exitCode: result.exitCode, ms: Date.now() - started, output: output.slice(-LOGGED_OUTPUT_CHARS) },
      'proof ran in sandbox',
    );
    return result.exitCode === 0 ? { pass: true } : { pass: false, output };
  } finally {
    await dispose(sandbox);
  }
};
