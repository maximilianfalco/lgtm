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
// `owner` is the account this device last synced with, so one account's progress never moves into another.
// `login` changes on every log in, so a reply from before a newer log in (in any tab) is told apart even under the same name.
export type Save = { version: typeof VERSION; daily: ByDate; replays: ByDate; ranked: Ranked; settings: Settings; owner?: string; login?: string };

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

export const emptySave = (): Save => ({
  version: VERSION,
  daily: {},
  replays: {},
  ranked: {},
  settings: { layout: 'inline', theme: 'system', reduceMotion: false, seenHowTo: false, skipOfferClosed: false },
});

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const STATUSES = new Set(['unopened', 'playing', 'solved', 'missed']);
const isTime = (v: unknown) => v === undefined || typeof v === 'number';
const isTry = (t: unknown) => isRecord(t) && typeof t.line === 'number' && typeof t.reason === 'string' && typeof t.hit === 'boolean';
const isGame = (g: unknown): g is Game =>
  isRecord(g) && STATUSES.has(g.status as string) && Array.isArray(g.tries) && g.tries.every(isTry) && Number.isInteger(g.leadsUsed) && isTime(g.openedAt) && isTime(g.closedAt);
const isToken = (r: unknown): r is Ranked[string] => isRecord(r) && typeof r.token === 'string' && typeof r.sent === 'boolean';

const keep = <T>(raw: Record<string, unknown>, ok: (v: unknown) => v is T) =>
  Object.fromEntries(Object.entries(raw).filter((entry): entry is [string, T] => ok(entry[1])));

function days(raw: Record<string, unknown>): ByDate {
  const kept = Object.entries(raw).map(([date, games]) => [date, isRecord(games) ? keep(games, isGame) : {}] as const);
  return Object.fromEntries(kept.filter(([, games]) => Object.keys(games).length));
}

/** A save read back from storage or the server, or null when it is not one. Broken games, tokens and settings are dropped. */
export function parseSave(raw: unknown): Save | null {
  if (!isRecord(raw) || raw.version !== VERSION) return null;
  // A field that is missing is empty (saves from before tokens have no `ranked`). One of the wrong type is not a save.
  const [daily, replays, ranked] = [raw.daily, raw.replays, raw.ranked].map(v => (v === undefined ? {} : isRecord(v) ? v : null));
  if (!daily || !replays || !ranked) return null;
  // Settings merge one level down, so a save from before a setting existed still gets its default.
  const empty = emptySave();
  const settings = Object.entries(isRecord(raw.settings) ? raw.settings : {}).filter(
    ([key, value]) => key in empty.settings && typeof value === typeof empty.settings[key as keyof Settings],
  );
  return {
    version: VERSION,
    daily: days(daily),
    replays: days(replays),
    ranked: keep(ranked, isToken),
    settings: { ...empty.settings, ...Object.fromEntries(settings) },
    ...(typeof raw.owner === 'string' && { owner: raw.owner }),
    ...(typeof raw.login === 'string' && { login: raw.login }),
  };
}

// Private windows and blocked site data throw on access, so both reads and writes fall back quietly.
export function loadSave(storage: Storage): Save {
  try {
    return parseSave(JSON.parse(storage.getItem(SAVE_KEY) ?? 'null')) ?? emptySave();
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

/** A logged in result makes its token the day's token, even if a sync swapped in another one, unless the device changed account.
 *  An anonymous one only marks its own token, which a login may have taken into the account. The next sync then names it. */
export function markSent(save: Save, date: string, token: string, owner?: string): Save {
  const same = owner === undefined ? save.ranked[date]?.token === token : save.owner === owner;
  return same ? { ...save, ranked: { ...save.ranked, [date]: { token, sent: true } } } : save;
}

export const unsentToken = (save: Save, date: string): string | undefined =>
  save.ranked[date]?.sent === false ? save.ranked[date].token : undefined;

/** Forgets one day's daily game and open token. Used after that day's case is regenerated in dev. */
export function forgetDay(save: Save, date: string): Save {
  const { [date]: _game, ...daily } = save.daily;
  const { [date]: _token, ...ranked } = save.ranked;
  return { ...save, daily, ranked };
}

const STAGE = { unopened: 0, playing: 1, solved: 2, missed: 2 };

// A finished game beats an unfinished one. Two finished games keep the account's, since it came first.
// Two unfinished ones keep the most tries and the most leads, so a lead's time cost can't be dropped.
function furtherGame(device: Game, account: Game): Game {
  const diff = STAGE[device.status] - STAGE[account.status];
  if (diff) return diff > 0 ? device : account;
  if (STAGE[account.status] === 2) return account;
  const ahead = account.tries.length > device.tries.length ? account : device;
  return { ...ahead, leadsUsed: Math.max(device.leadsUsed, account.leadsUsed) };
}

function mergeDays(device: ByDate, account: ByDate): ByDate {
  const merged: ByDate = { ...account };
  for (const [date, games] of Object.entries(device)) {
    const day = { ...merged[date] };
    for (const [language, game] of Object.entries(games) as [LanguageId, Game][]) {
      const other = day[language];
      day[language] = other ? furtherGame(game, other) : game;
    }
    merged[date] = day;
  }
  return merged;
}

/** Joins a device save into the account save. Per day a token whose result was sent wins, else the account's. Settings follow the device. */
export function mergeSaves(device: Save, account: Save): Save {
  const ranked: Ranked = { ...device.ranked };
  for (const [date, kept] of Object.entries(account.ranked)) {
    const mine = device.ranked[date];
    if (mine?.token === kept.token) ranked[date] = { ...kept, sent: kept.sent || mine.sent };
    else if (!(mine?.sent && !kept.sent)) ranked[date] = kept;
  }
  return {
    version: VERSION,
    daily: mergeDays(device.daily, account.daily),
    replays: mergeDays(device.replays, account.replays),
    ranked,
    settings: device.settings,
  };
}
