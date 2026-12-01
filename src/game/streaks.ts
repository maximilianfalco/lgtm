import type { Game } from './game';

export type Streaks = { daily: number; bestDaily: number; win: number; bestWin: number };

const DAY_MS = 86_400_000;
const dayIndex = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY_MS;

/**
 * Daily streak: days in a row with at least one accusation on a daily case. Win streak: days in a row with a solve.
 * Pass daily cases only, since archive replays never count. Today not played yet keeps both streaks alive.
 */
export function streaks(history: { date: string; game: Game }[], today: string): Streaks {
  const tried = new Set<number>();
  const won = new Set<number>();
  for (const { date, game } of history) {
    if (game.tries.length) tried.add(dayIndex(date));
    if (game.status === 'solved') won.add(dayIndex(date));
  }
  const playedToday = tried.has(dayIndex(today));
  const [daily, bestDaily] = run(tried, dayIndex(today), playedToday);
  const [win, bestWin] = run(won, dayIndex(today), playedToday);
  return { daily, bestDaily, win, bestWin };
}

// A streak may end yesterday only while today is still unplayed. A played but unwon today ends the win streak.
function run(days: Set<number>, today: number, playedToday: boolean): [current: number, best: number] {
  let best = 0;
  for (const day of days) {
    if (days.has(day - 1)) continue;
    let length = 1;
    while (days.has(day + length)) length++;
    best = Math.max(best, length);
  }
  const end = days.has(today) || playedToday ? today : today - 1;
  let current = 0;
  while (days.has(end - current)) current++;
  return [current, best];
}
