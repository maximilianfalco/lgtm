import { describe, expect, test } from 'vitest';
import { runCheck } from './check';

const step = (name: string, code: number, stdout = '') => ({
  name,
  run: () => Promise.resolve({ code, ms: 5, stderr: '', stdout }),
});

describe('runCheck', () => {
  test('exits 0 when every step passes', async () => {
    const result = await runCheck([step('lint', 0), step('types', 0)]);
    expect(result.code).toBe(0);
    expect(result.report).toContain('all checks passed');
  });

  test('exits 1 and names the failing step with its output', async () => {
    const result = await runCheck([step('lint', 0), step('puzzles', 1, 'FAIL 2026-11-29 #42')]);
    expect(result.code).toBe(1);
    expect(result.failed).toStrictEqual(['puzzles']);
    expect(result.report).toContain('FAIL 2026-11-29 #42');
    expect(result.report).toContain('check failed');
  });

  test('runs the steps at the same time', async () => {
    const started: string[] = [];
    let release = () => {};
    const gate = new Promise<void>(resolve => (release = resolve));
    const slow = (name: string) => ({
      name,
      run: async () => {
        started.push(name);
        if (started.length === 2) release();
        await gate;
        return { code: 0, ms: 1, stderr: '', stdout: '' };
      },
    });
    expect((await runCheck([slow('lint'), slow('tests')])).code).toBe(0);
    expect(started).toStrictEqual(['lint', 'tests']);
  });
});
