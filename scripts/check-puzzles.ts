import { puzzleFileProblems, readSeedPuzzles } from '../src/puzzle/files';
import { prove } from './proof/prove';

let failed = 0;
for (const puzzle of readSeedPuzzles()) {
  const problems = puzzleFileProblems(`${puzzle.date}.json`, puzzle);
  const proof = await prove(puzzle);
  if (!proof.ok) problems.push(proof.problem);
  else if (proof.failure !== puzzle.proof.failure) problems.push(`proof.failure is stale, now: ${proof.failure}`);
  console.log(`${problems.length ? 'FAIL' : 'ok  '} ${puzzle.date} #${puzzle.number}${problems.map(p => `\n  - ${p}`).join('')}`);
  failed += problems.length ? 1 : 0;
}
process.exit(failed ? 1 : 0);
