import type { Command } from 'commander';
import { prove } from '../../../scripts/proof/prove';
import { puzzleDayProblems } from '../../../src/puzzle/files';
import { puzzleStore } from '../../../src/puzzle/store';
import { todayUtc } from '../../../src/puzzle/today';
import { bad, dim, formatTable, ok } from '../lib/print';

export function registerPuzzle(program: Command) {
  program
    .command('puzzle [date]')
    .description("One puzzle in detail: its answer line, shape checks and a fresh proof run. Defaults to today's UTC date.")
    .option('--no-proof', 'skip running the proof test')
    .action(async (date: string | undefined, options: { proof: boolean }) => {
      const day = date ?? todayUtc();
      const puzzle = await puzzleStore().forDate(day);
      if (!puzzle) {
        console.log(bad(`no puzzle for ${day} in the db. Make one: npm run make-puzzle -- ${day}`));
        process.exit(1);
      }
      const lines = puzzle.after.split('\n');
      const problems = puzzleDayProblems(puzzle);
      console.log(
        formatTable(['field', 'value'], [
          ['case', `#${puzzle.number} ${puzzle.date} (${puzzle.language}, ${puzzle.difficulty})`],
          ['title', puzzle.title],
          ['file', puzzle.file],
          ['answer', `line ${puzzle.answer.line}, ${puzzle.answer.reason}`],
          ['culprit', lines[puzzle.answer.line - 1]?.trim() ?? bad('no such line')],
          ['leads', puzzle.leads.join(' / ')],
          ['saved failure', puzzle.proof.failure],
        ]),
      );
      if (options.proof) {
        const proof = await prove(puzzle);
        if (!proof.ok) problems.push(proof.problem);
        else if (proof.failure !== puzzle.proof.failure) problems.push(`proof.failure is stale, now: ${proof.failure}`);
        else console.log(`\n${ok('proof: the test fails on the PR and passes on the fix')}`);
      } else console.log(`\n${dim('proof skipped')}`);
      console.log(problems.length ? problems.map(p => bad(p)).join('\n') : ok('shape checks pass'));
      process.exit(problems.length ? 1 : 0);
    });
}
