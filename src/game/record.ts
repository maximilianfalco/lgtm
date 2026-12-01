import { savedStreaks, type Save } from '@/storage/save';
import { elapsedMs, type Game } from './game';
import type { Streaks } from './streaks';

export type RecordStats = {
  cases: number;
  solveRate: number;
  leadsUsed: number;
  bestMs?: number;
  averageMs?: number;
  todayMs?: number;
  triesNeeded: { 1: number; 2: number; 3: number; missed: number };
  streaks: Streaks;
};

const finished = (game: Game) => game.status === 'solved' || game.status === 'missed';

/** Stats over finished daily cases only. Replays never count. */
export function recordStats(save: Save, today: string): RecordStats {
  const days = Object.entries(save.daily).flatMap(([date, games]) =>
    Object.values(games).filter(finished).map(game => ({ date, game })),
  );
  const solveTimes = days.filter(d => d.game.status === 'solved').map(d => elapsedMs(d.game, 0));
  const triesNeeded: RecordStats['triesNeeded'] = { 1: 0, 2: 0, 3: 0, missed: 0 };
  for (const { game } of days) {
    if (game.status === 'missed') triesNeeded.missed++;
    else triesNeeded[game.tries.length as 1 | 2 | 3]++;
  }
  const today_ = days.find(d => d.date === today);
  return {
    cases: days.length,
    solveRate: days.length ? solveTimes.length / days.length : 0,
    leadsUsed: days.reduce((sum, d) => sum + d.game.leadsUsed, 0),
    bestMs: solveTimes.length ? Math.min(...solveTimes) : undefined,
    averageMs: solveTimes.length ? solveTimes.reduce((a, b) => a + b, 0) / solveTimes.length : undefined,
    todayMs: today_ && elapsedMs(today_.game, 0),
    triesNeeded,
    streaks: savedStreaks(save, today),
  };
}

const DAY_MS = 86_400_000;

export const msUntilNextCase = (now: number): number => DAY_MS - (now % DAY_MS);
