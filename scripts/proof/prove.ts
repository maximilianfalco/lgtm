import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import type { LanguageId } from '../../src/languages';
import type { OtherFile } from '../../src/puzzle/puzzle';
import { RUNNERS } from './runners';

// Inside the project so a TS test can import vitest from our node_modules. From cwd, since Next would bundle an import.meta.url path.
const PROOF_DIR = join(process.cwd(), 'node_modules', '.cache', 'lgtm-proof');

type Proof = { ok: true; failure: string } | { ok: false; problem: string };
export type Run = { pass: true } | { pass: false; output: string };
export type TestJob = { files: Record<string, string>; command: [string, ...string[]] };
export type TestRunner = (job: TestJob, signal?: AbortSignal) => Promise<Run>;

// The line players see on the reveal, like "AssertionError: expected 7 to be 10".
function failureLine(output: string): string {
  const lines = output.replace(/\x1b\[[0-9;]*m/g, '').split('\n').map(l => l.trim());
  return lines.find(l => /\b\w*Error\b/.test(l)) ?? lines.filter(Boolean).slice(-3).join('\n');
}

type Code = { language: LanguageId; file?: string; after: string; fixed: string; test: string; otherFiles?: OtherFile[] };

// A multi-file PR keeps its real paths, so its files can import each other. A one-file PR is always `codeFile`.
function testJob({ language, file, otherFiles = [], test }: Code, code: string): TestJob {
  const { codeFile, testFile, extraFiles = {}, command } = RUNNERS[language];
  const prCode = file && otherFiles.length ? { [file]: code, ...Object.fromEntries(otherFiles.map(f => [f.file, f.after])) } : { [codeFile]: code };
  return { files: { ...prCode, [testFile]: test, ...extraFiles }, command };
}

export const localRunner: TestRunner = async ({ files, command }, signal) => {
  await mkdir(PROOF_DIR, { recursive: true });
  const dir = await mkdtemp(join(PROOF_DIR, 'run-'));
  try {
    for (const [name, text] of Object.entries(files)) {
      await mkdir(dirname(join(dir, name)), { recursive: true });
      await writeFile(join(dir, name), text);
    }
    const [bin, ...args] = command;
    await promisify(execFile)(bin, args, { cwd: dir, timeout: 60_000, signal });
    return { pass: true };
  } catch (error) {
    signal?.throwIfAborted();
    const { stdout = '', stderr = '' } = error as { stdout?: string; stderr?: string };
    return { pass: false, output: `${stdout}\n${stderr}` };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
};

/** A puzzle has one real bug only when its test fails on `after` and passes on `fixed`. */
export async function prove(p: Code, run: TestRunner = localRunner, signal?: AbortSignal): Promise<Proof> {
  const buggy = await run(testJob(p, p.after), signal);
  if (buggy.pass) return { ok: false, problem: 'the test passes on the buggy code' };
  if (!(await run(testJob(p, p.fixed), signal)).pass) return { ok: false, problem: 'the test fails on the fix' };
  return { ok: true, failure: failureLine(buggy.output) };
}
