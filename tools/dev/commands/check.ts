import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Command } from 'commander';
import { featureMapReport } from '../lib/featureMap';
import { FEATURE_MAP_PATH, REPO_ROOT } from '../lib/paths';
import { bad, dim, formatTable, mark, ok } from '../lib/print';
import { run, type RunResult } from '../lib/run';
import { SCRATCH_DIST_DIR } from '../lib/server';

export type CheckStep = { name: string; run: () => Promise<RunResult> };

const npm = (name: string, script: string, env?: Record<string, string>): CheckStep => ({
  name,
  run: () => run('npm', ['run', '-s', script], REPO_ROOT, env),
});

/** Reads the feature map from disk and checks its code paths against the repo. */
export async function readFeatureMap({ check }: { check: boolean }) {
  const markdown = await readFile(FEATURE_MAP_PATH, 'utf8');
  return featureMapReport({ check, exists: file => existsSync(join(REPO_ROOT, file)), markdown });
}

const featureMapStep: CheckStep = {
  name: 'feature map',
  run: async () => {
    const started = Date.now();
    const { code, report } = await readFeatureMap({ check: true });
    return { code, ms: Date.now() - started, stdout: report, stderr: '' };
  },
};

export const CHECK_STEPS: CheckStep[] = [
  npm('lint', 'lint'),
  npm('types', 'typecheck'),
  npm('tests', 'test'),
  npm('puzzles', 'check-puzzles'),
  featureMapStep,
];
// The scratch build folder, so a build never breaks a running `next dev`.
const BUILD_STEP = npm('build', 'build', { LGTM_DIST_DIR: SCRATCH_DIST_DIR });

const tail = (text: string, lines: number) => text.trim().split('\n').slice(-lines).join('\n');

/** Runs every step at once and builds one pass or fail table. Any failed step makes the code 1. */
export async function runCheck(steps: CheckStep[]) {
  const started = Date.now();
  const results = await Promise.all(steps.map(async step => ({ name: step.name, result: await step.run() })));
  const failed = results.filter(r => r.result.code !== 0);
  const table = formatTable(
    ['step', 'status', 'time'],
    results.map(r => [r.name, mark(r.result.code === 0), `${r.result.ms}ms`]),
  );
  const details = failed.map(r => `\n${bad(r.name)}\n${dim(tail(`${r.result.stdout}\n${r.result.stderr}`, 40))}`);
  const end = `\n${failed.length ? bad('check failed') : ok('all checks passed')} ${dim(`in ${Date.now() - started}ms`)}`;
  return { code: failed.length ? 1 : 0, failed: failed.map(r => r.name), report: [table, ...details, end].join('\n') };
}

export function registerCheck(program: Command) {
  program
    .command('check')
    .description('Run lint, types, tests, the puzzle proofs and the feature map check together. The gate before every commit.')
    .option('--build', 'also run next build (slow)')
    .action(async (options: { build?: boolean }) => {
      const result = await runCheck(CHECK_STEPS);
      console.log(result.report);
      // After, not alongside: the build writes types that tsc reads, so in parallel the types step flakes.
      const build = options.build ? await runCheck([BUILD_STEP]) : { code: 0, report: '' };
      if (options.build) console.log(`\n${build.report}`);
      process.exitCode = result.code || build.code;
    });

  program
    .command('featuremap')
    .description('Count feature map rows by status and flag built rows whose code paths are missing.')
    .option('--check', 'exit 1 on drift')
    .action(async (options: { check?: boolean }) => {
      const result = await readFeatureMap({ check: Boolean(options.check) });
      console.log(result.report);
      process.exitCode = result.code;
    });
}
