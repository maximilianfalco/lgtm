import { elapsedMs, type Game } from '@/game/game';
import type { Puzzle } from '@/puzzle/puzzle';

type Kind = 'daily' | 'replay';
export type Event = [name: string, props: Record<string, unknown>];

export const caseProps = (puzzle: Pick<Puzzle, 'number' | 'date' | 'difficulty'>, kind: Kind) => ({
  case_number: puzzle.number,
  case_date: puzzle.date,
  difficulty: puzzle.difficulty,
  kind,
});

/** What one accusation sends: the try, plus case_finished when it ends the case. A guess the game ignored sends nothing. */
export function accuseEvents(puzzle: Pick<Puzzle, 'number' | 'date' | 'difficulty'>, kind: Kind, before: Game, after: Game): Event[] {
  if (after.tries.length === before.tries.length) return [];
  const base = caseProps(puzzle, kind);
  const last = after.tries.at(-1)!;
  const events: Event[] = [['line_accused', { ...base, try: after.tries.length, hit: last.hit, ...(last.hit && { right_charge: !!last.reasonRight }) }]];
  if (after.status === 'solved' || after.status === 'missed') {
    events.push([
      'case_finished',
      { ...base, solved: after.status === 'solved', tries: after.tries.length, time_ms: elapsedMs(after, after.closedAt ?? 0), leads_used: after.leadsUsed },
    ]);
  }
  return events;
}
