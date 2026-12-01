import { spawn } from 'node:child_process';

export type RunResult = { code: number; ms: number; stdout: string; stderr: string };

/** Runs a command to the end and keeps its output and time. Never throws on a non-zero exit. */
export function run(command: string, args: string[], cwd: string, env: Record<string, string> = {}): Promise<RunResult> {
  const started = Date.now();
  return new Promise(resolve => {
    const child = spawn(command, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => (stdout += chunk));
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk));
    child.on('error', error => resolve({ code: 1, ms: Date.now() - started, stdout, stderr: error.message }));
    child.on('close', code => resolve({ code: code ?? 1, ms: Date.now() - started, stdout, stderr }));
  });
}
