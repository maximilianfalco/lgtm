import { Command } from 'commander';
import { registerApp } from './commands/app';
import { registerCheck } from './commands/check';
import { registerDbtest } from './commands/dbtest';
import { registerEnv } from './commands/env';
import { registerPuzzle } from './commands/puzzle';

const program = new Command()
  .name('lgtm-dev')
  .description('Local dev tool. Gives an agent reproducible evidence that lgtm works, surface by surface.');

[registerCheck, registerEnv, registerPuzzle, registerApp, registerDbtest].forEach(register => register(program));

await program.parseAsync(process.argv);
