import { readSeedPuzzles } from '../src/puzzle/files';
import { puzzleStore } from '../src/puzzle/store';

// Adds only the seed cases the db lacks, so it never overwrites a case made since.
const store = puzzleStore();
let added = 0;
for (const puzzle of readSeedPuzzles()) {
  if (await store.forDate(puzzle.date)) continue;
  await store.save(puzzle);
  added++;
}
console.log(`seeded ${added} puzzles`);
process.exit(0);
