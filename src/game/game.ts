import { LANGUAGES, type LanguageId } from '@/languages';

export const MAX_TRIES = 3;
export const LEAD_COSTS_MS = [10_000, 20_000];
export const MAX_LEADS = LEAD_COSTS_MS.length;
export const REASONS = ['bug', 'security', 'perf', 'breaks-other'] as const;
export type Reason = (typeof REASONS)[number];
export type Difficulty = 'easy' | 'medium' | 'hard';

export type Guess = { line: number; reason: Reason };
export type Try = Guess & { hit: boolean; reasonRight?: boolean };
// Times are epoch ms. The clock starts when the player opens the case and stops when it is solved or missed.
export type Game = {
  tries: Try[];
  status: 'unopened' | 'playing' | 'solved' | 'missed';
  leadsUsed: number;
  openedAt?: number;
  closedAt?: number;
};

export const newGame = (): Game => ({ tries: [], status: 'unopened', leadsUsed: 0 });

export const openCase = (game: Game, now: number): Game =>
  game.status === 'unopened' ? { ...game, status: 'playing', openedAt: now } : game;

export function guess(game: Game, answer: Guess, { line, reason }: Guess, now: number): Game {
  if (game.status !== 'playing' || game.tries.some(t => t.line === line)) return game;
  const hit = line === answer.line;
  const tries = [...game.tries, hit ? { line, reason, hit, reasonRight: reason === answer.reason } : { line, reason, hit }];
  const status = hit ? 'solved' : tries.length >= MAX_TRIES ? 'missed' : 'playing';
  return { ...game, tries, status, ...(status !== 'playing' && { closedAt: now }) };
}

export const takeLead = (game: Game): Game =>
  game.status === 'playing' && game.leadsUsed < MAX_LEADS ? { ...game, leadsUsed: game.leadsUsed + 1 } : game;

export const leadCostMs = (leadsUsed: number): number =>
  LEAD_COSTS_MS.slice(0, leadsUsed).reduce((sum, ms) => sum + ms, 0);

export const elapsedMs = (game: Game, now: number): number =>
  game.openedAt === undefined ? 0 : (game.closedAt ?? now) - game.openedAt + leadCostMs(game.leadsUsed);

export function formatTime(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function shareText(
  puzzle: { number: number; language: LanguageId; difficulty: Difficulty },
  game: Game,
): string {
  const squares = game.tries.map(t => (t.hit ? '🟩' : '🟥')).join('');
  const hit = game.tries.find(t => t.hit);
  const tail = hit ? `+ reason ${hit.reasonRight ? '✅' : '❌'}` : 'missed';
  const header = `lgtm #${puzzle.number} (${LANGUAGES[puzzle.language].short}, ${puzzle.difficulty})`;
  const leads = game.leadsUsed ? ` (${game.leadsUsed} lead${game.leadsUsed === 1 ? '' : 's'})` : '';
  return `${header}\n${squares} ${tail}\n⏱ ${formatTime(elapsedMs(game, game.closedAt ?? 0))}${leads}`;
}

// Mon and Tue easy, Wed and Thu medium, Fri hard, the weekend medium.
const BY_WEEKDAY: Difficulty[] = ['medium', 'easy', 'easy', 'medium', 'medium', 'hard', 'medium'];

export const difficultyFor = (date: string): Difficulty => BY_WEEKDAY[new Date(`${date}T00:00:00Z`).getUTCDay()];
