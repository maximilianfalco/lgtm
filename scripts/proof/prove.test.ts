import { describe, expect, test } from 'vitest';
import type { LanguageId } from '../../src/languages';
import { prove } from './prove';

type Case = { after: string; fixed: string; test: string };

const cases: Record<LanguageId, Case> = {
  typescript: {
    after: 'export const double = (n: number) => n + 2;\n',
    fixed: 'export const double = (n: number) => n * 2;\n',
    test: "import { expect, test } from 'vitest';\nimport { double } from './code';\ntest('doubles', () => expect(double(5)).toBe(10));\n",
  },
};

describe.each(Object.entries(cases))('%s', { timeout: 30_000 }, (language, c) => {
  const run = (over: Partial<Case>) => prove({ language: language as LanguageId, ...c, ...over });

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
