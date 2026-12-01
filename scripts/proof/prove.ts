import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { LanguageId } from '../../src/languages';
import { RUNNERS } from './runners';

// Inside the project so a TS test can import vitest from our node_modules. From cwd, since Next would bundle an import.meta.url path.
const PROOF_DIR = join(process.cwd(), 'node_modules', '.cache', 'lgtm-proof');

type Proof = { ok: true; failure: string } | { ok: false; problem: string };
type Run = { pass: true } | { pass: false; output: string };

// The line players see on the reveal, like "AssertionError: expected 7 to be 10".
function failureLine(output: string): string {
  const lines = output.replace(/\x1b\[[0-9;]*m/g, '').split('\n').map(l => l.trim());
  return lines.find(l => /\b\w*Error\b/.test(l)) ?? lines.filter(Boolean).slice(-3).join('\n');
}

async function runTest(language: LanguageId, code: string, test: string): Promise<Run> {
  const { codeFile, testFile, extraFiles = {}, command } = RUNNERS[language];
  await mkdir(PROOF_DIR, { recursive: true });
  const dir = await mkdtemp(join(PROOF_DIR, 'run-'));
  try {
    await writeFile(join(dir, codeFile), code);
    await writeFile(join(dir, testFile), test);
    for (const [name, text] of Object.entries(extraFiles)) await writeFile(join(dir, name), text);
    const [bin, ...args] = command;
    await promisify(execFile)(bin, args, { cwd: dir, timeout: 60_000 });
    return { pass: true };
  } catch (error) {
    const { stdout = '', stderr = '' } = error as { stdout?: string; stderr?: string };
    return { pass: false, output: `${stdout}\n${stderr}` };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** A puzzle has one real bug only when its test fails on `after` and passes on `fixed`. */
export async function prove(p: { language: LanguageId; after: string; fixed: string; test: string }): Promise<Proof> {
  const buggy = await runTest(p.language, p.after, p.test);
  if (buggy.pass) return { ok: false, problem: 'the test passes on the buggy code' };
  if (!(await runTest(p.language, p.fixed, p.test)).pass) return { ok: false, problem: 'the test fails on the fix' };
  return { ok: true, failure: failureLine(buggy.output) };
}
