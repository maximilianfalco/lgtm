import type { Game } from '@/game/game';
import { streaks, type Streaks } from '@/game/streaks';
import type { LanguageId } from '@/languages';

export const SAVE_KEY = 'lgtm:save';
const VERSION = 1;

export type Settings = {
  layout: 'inline' | 'panel';
  theme: 'system' | 'light' | 'dark';
  reduceMotion: boolean;
  seenHowTo: boolean;
  skipOfferClosed: boolean;
};
type ByDate = Record<string, Partial<Record<LanguageId, Game>>>;

// `ranked` holds the open token of each daily case and whether its result went out.
type Ranked = Record<string, { token: string; sent: boolean }>;

// Streaks are not stored. They are worked out from `daily` so they can never drift from the games.
export type Save = { version: typeof VERSION; daily: ByDate; replays: ByDate; ranked: Ranked; settings: Settings };

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

export const emptySave = (): Save => ({
  version: VERSION,
  daily: {},
  replays: {},
  ranked: {},
  settings: { layout: 'inline', theme: 'system', reduceMotion: false, seenHowTo: false, skipOfferClosed: false },
});

// Private windows and blocked site data throw on access, so both reads and writes fall back quietly.
export function loadSave(storage: Storage): Save {
  try {
    const saved = JSON.parse(storage.getItem(SAVE_KEY) ?? 'null');
    if (saved?.version !== VERSION) return emptySave();
    // Settings merge one level down, so a save from before a setting existed still gets its default.
    const empty = emptySave();
    return { ...empty, ...saved, settings: { ...empty.settings, ...saved.settings } };
  } catch {
    return emptySave();
  }
}

export function writeSave(storage: Storage, save: Save): void {
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {}
}

export function recordGame(
  save: Save,
  { date, language, kind }: { date: string; language: LanguageId; kind: 'daily' | 'replay' },
  game: Game,
): Save {
  const field = kind === 'daily' ? 'daily' : 'replays';
  return { ...save, [field]: { ...save[field], [date]: { ...save[field][date], [language]: game } } };
}

export const updateSettings = (save: Save, settings: Partial<Settings>): Save => ({
  ...save,
  settings: { ...save.settings, ...settings },
});

export const savedStreaks = (save: Save, today: string): Streaks =>
  streaks(
    Object.entries(save.daily).flatMap(([date, games]) => Object.values(games).map(game => ({ date, game }))),
    today,
  );

export const saveToken = (save: Save, date: string, token: string): Save => ({
  ...save,
  ranked: { ...save.ranked, [date]: save.ranked[date] ?? { token, sent: false } },
});

export const markSent = (save: Save, date: string): Save =>
  save.ranked[date] ? { ...save, ranked: { ...save.ranked, [date]: { ...save.ranked[date], sent: true } } } : save;

export const unsentToken = (save: Save, date: string): string | undefined =>
  save.ranked[date]?.sent === false ? save.ranked[date].token : undefined;

/** Forgets one day's daily game and open token. Used after that day's case is regenerated in dev. */
export function forgetDay(save: Save, date: string): Save {
  const { [date]: _game, ...daily } = save.daily;
  const { [date]: _token, ...ranked } = save.ranked;
  return { ...save, daily, ranked };
}
