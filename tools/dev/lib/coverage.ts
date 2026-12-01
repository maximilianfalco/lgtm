import { difficultyFor } from '../../../src/game/game';
import { addDays } from '../../../src/puzzle/today';

export { addDays };

/** Today and the next days in UTC, each with the difficulty its weekday wants and whether a puzzle exists. */
export const puzzleCoverage = ({ today, days, dates }: { today: string; days: number; dates: Set<string> }) =>
  Array.from({ length: days }, (_, i) => addDays(today, i)).map(date => ({
    date,
    difficulty: difficultyFor(date),
    ready: dates.has(date),
  }));
