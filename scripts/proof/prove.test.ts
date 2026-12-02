import { describe, expect, test } from 'vitest';
import type { LanguageId } from '../../src/languages';
import { localRunner, prove, type TestJob, type TestRunner } from './prove';
import { cappedCommand, sandboxRunner } from './sandbox';

type Case = { after: string; fixed: string; test: string };

const cases: Record<LanguageId, Case> = {
  typescript: {
    after: 'export const double = (n: number) => n + 2;\n',
    fixed: 'export const double = (n: number) => n * 2;\n',
    test: "import { expect, test } from 'vitest';\nimport { double } from './code';\ntest('doubles', () => expect(double(5)).toBe(10));\n",
  },
};

const runners: [string, TestRunner][] = [
  ['local', localRunner],
  ...(process.env.LGTM_SANDBOX_TEST ? [['vercel sandbox', sandboxRunner] as [string, TestRunner]] : []),
];
const combos = runners.flatMap(([name, runner]) => Object.entries(cases).map(([language, c]) => [`${name} ${language}`, runner, language, c] as const));

describe.each(combos)('%s', { timeout: 180_000 }, (_name, runner, language, c) => {
  const run = (over: Partial<Case>) => prove({ language: language as LanguageId, ...c, ...over }, runner);

  test('a real bug fails on the buggy code and passes on the fix, and keeps the failure message', async () => {
    expect(await run({})).toEqual({ ok: true, failure: expect.stringContaining('expected 7 to be 10') });
  });

  test('a test that passes on the buggy code proves nothing', async () => {
    expect(await run({ after: c.fixed })).toEqual({ ok: false, problem: 'the test passes on the buggy code' });
  });

  test('a test that fails on the fix proves nothing', async () => {
    expect(await run({ fixed: c.after })).toEqual({ ok: false, problem: 'the test fails on the fix' });
  });
});

const multi = {
  language: 'typescript' as const,
  file: 'web/profile.ts',
  after: "import { user } from '../api/users';\nexport const handle = () => (user.user_id ? 'ok' : 'guest');\n",
  fixed: "import { user } from '../api/users';\nexport const handle = () => (user.userId ? 'ok' : 'guest');\n",
  otherFiles: [{ file: 'api/users.ts', before: '', after: 'export const user: Record<string, unknown> = { userId: 1 };\n' }],
  test: "import { expect, test } from 'vitest';\nimport { handle } from './web/profile';\ntest('reads the id', () => expect(handle()).toBe('ok'));\n",
};

describe('a multi-file pr', { timeout: 180_000 }, () => {
  test('proves with every file at its own path, so imports across files work', async () => {
    expect(await prove(multi, localRunner)).toEqual({ ok: true, failure: expect.stringContaining("expected 'guest' to be 'ok'") });
  });

  test('hands the runner every file at its path, with the main file buggy first', async () => {
    const jobs: TestJob[] = [];
    const runner: TestRunner = async job => {
      jobs.push(job);
      return jobs.length === 1 ? { pass: false, output: 'AssertionError: x' } : { pass: true };
    };
    await prove(multi, runner);
    expect(Object.keys(jobs[0].files).sort()).toEqual(['api/users.ts', 'code.test.ts', 'vitest.config.mjs', 'web/profile.ts']);
    expect(jobs.map(j => j.files['web/profile.ts'])).toEqual([multi.after, multi.fixed]);
  });
});

describe('prove with a given runner', () => {
  test('hands the runner the code, the test and the config, buggy code first', async () => {
    const jobs: TestJob[] = [];
    const runner: TestRunner = async job => {
      jobs.push(job);
      return jobs.length === 1 ? { pass: false, output: 'AssertionError: expected 7 to be 10' } : { pass: true };
    };
    expect(await prove({ language: 'typescript', ...cases.typescript }, runner)).toEqual({ ok: true, failure: 'AssertionError: expected 7 to be 10' });
    expect(jobs.map(j => j.files['code.ts'])).toEqual([cases.typescript.after, cases.typescript.fixed]);
    expect(Object.keys(jobs[0].files).sort()).toEqual(['code.test.ts', 'code.ts', 'vitest.config.mjs']);
    expect(jobs[0].command[0]).toBe('npx');
  });
});

describe('runner limits', () => {
  test('the local runner stops at the deadline instead of reporting a failed test', async () => {
    const deadline = AbortSignal.abort(new Error('out of time'));
    await expect(localRunner({ files: {}, command: ['node', '-e', 'setTimeout(() => {}, 10000)'] }, deadline)).rejects.toThrow('out of time');
  });

  test('the sandbox command caps output and keeps the test exit code', () => {
    expect(cappedCommand(['npx', 'vitest', 'run'])).toEqual(['bash', '-c', 'set -o pipefail; "$@" 2>&1 | head -c 65536', 'capped', 'npx', 'vitest', 'run']);
  });
});
