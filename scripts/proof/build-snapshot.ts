import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Sandbox } from '@vercel/sandbox';
import vitestPackage from 'vitest/package.json';
import { RUNNERS } from './runners';
import { dispose, SANDBOX_DIR } from './sandbox';

const sandbox = await Sandbox.create({ timeout: 10 * 60_000, tags: { app: 'lgtm', job: 'proof-snapshot' } });
const step = async (cmd: string, args: string[]) => {
  const result = await sandbox.runCommand({ cmd, args, cwd: SANDBOX_DIR });
  if (result.exitCode !== 0) throw new Error(`${cmd} ${args.join(' ')} failed:\n${await result.stderr()}`);
  return result.stdout();
};

await sandbox.writeFiles([{ path: `${SANDBOX_DIR}/package.json`, content: Buffer.from('{"private":true,"type":"module"}\n') }]);
await step('npm', ['install', '--no-audit', '--no-fund', `vitest@${vitestPackage.version}`]);
const { snapshotId } = await sandbox.snapshot({ expiration: 0 });
await dispose(sandbox);

const smoke = await Sandbox.create({ source: { type: 'snapshot', snapshotId }, persistent: false, networkPolicy: 'deny-all', timeout: 3 * 60_000, tags: { app: 'lgtm', job: 'proof-snapshot' } });
try {
  const { extraFiles = {}, codeFile, testFile, command } = RUNNERS.typescript;
  await smoke.writeFiles(
    Object.entries({ ...extraFiles, [codeFile]: 'export const one = 1;\n', [testFile]: "import { expect, test } from 'vitest';\nimport { one } from './code';\ntest('one', () => expect(one).toBe(1));\n" }).map(
      ([name, text]) => ({ path: `${SANDBOX_DIR}/${name}`, content: Buffer.from(text) }),
    ),
  );
  const [cmd, ...args] = command;
  const result = await smoke.runCommand({ cmd, args, cwd: SANDBOX_DIR });
  if (result.exitCode !== 0) throw new Error(`smoke test failed on ${snapshotId}:\n${await result.stdout()}`);
} finally {
  await dispose(smoke);
}

const pinned = { snapshotId, vitest: vitestPackage.version, createdAt: new Date().toISOString() };
writeFileSync(join(process.cwd(), 'configs', 'proof-snapshot.json'), `${JSON.stringify(pinned, null, 2)}\n`);
console.log(`pinned ${snapshotId} (vitest ${vitestPackage.version}) in configs/proof-snapshot.json`);
