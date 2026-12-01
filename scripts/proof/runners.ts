import type { LanguageId } from '../../src/languages';

// The puzzle's code goes in `codeFile`, its test in `testFile`, plus any `extraFiles`, then `command` runs there.
export type Runner = {
  codeFile: string;
  testFile: string;
  extraFiles?: Record<string, string>;
  importHint: string;
  command: [string, ...string[]];
};

export const RUNNERS: Record<LanguageId, Runner> = {
  typescript: {
    codeFile: 'code.ts',
    testFile: 'code.test.ts',
    importHint: "import { expect, test } from 'vitest' and import the code from './code'",
    extraFiles: { 'vitest.config.mjs': "export default { test: { include: ['*.test.ts'] } };\n" },
    command: ['npx', 'vitest', 'run', '--root', '.', '--reporter', 'dot'],
  },
};
