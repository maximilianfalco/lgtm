'use client';

import { useSyncExternalStore } from 'react';
import { forgetBoards } from '@/leaderboard/client';
import { emptySave, mergeSaves, parseSave, type Save } from '@/storage/save';
import { currentSave, subscribeSave, updateSave } from '@/storage/useSave';

export type Account = { status: 'loading' } | { status: 'out' } | { status: 'in'; username: string };
type Who = 'in' | 'out' | 'unknown';

const PUSH_DELAY_MS = 1000;
const RETRY_MS = 5000;
const MAX_RETRY_MS = 60_000;
const DRAIN_TRIES = 25;
const REQUEST_MS = 15_000;
const LOADING: Account = { status: 'loading' };
const listeners = new Set<() => void>();
let account: Account = LOADING;
let started = false;
// The save as the server last returned it, so a change is only pushed when there is one.
let synced = '';
let queue: Promise<unknown> = Promise.resolve();
let timer: ReturnType<typeof setTimeout> | undefined;
let failures = 0;
let checkFailures = 0;
// While logging out nothing new is pushed, so a late reply can't bring the old save back.
let leaving = false;
// Goes up on every log in and log out, so an account check that started before one is ignored.
let session = 0;
let checking: Promise<Who> | undefined;
// The ranked tokens the server last sent back. A change means a sync may have named a time, so boards are fetched again.
let syncedRanked = '';

function set(next: Account) {
  account = next;
  listeners.forEach(listener => listener());
}

// Key order differs between the client and server merges, so saves are compared with sorted keys.
const canon = (save: Save) =>
  JSON.stringify(save, (_, value) => (value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : value));

// What the server keeps. The device's owner and login stay on the device.
const content = (save: Save) => canon({ ...save, owner: undefined, login: undefined });
// Who the device is on right now, across tabs. A reply that started under another mark is stale.
const mark = (save: Save) => `${save.owner ?? ''} ${save.login ?? ''}`;

const fresh = (save: Save, owner?: string): Save => ({ ...emptySave(), settings: save.settings, ...(owner && { owner }) });

function later(ms: number) {
  clearTimeout(timer);
  timer = setTimeout(() => void sync(), ms);
}

const backoff = (n: number) => Math.min(RETRY_MS * 2 ** n, MAX_RETRY_MS);

function retry(): false {
  if (!leaving && account.status === 'in') later(backoff(failures++));
  return false;
}

/** Logged out here or by the server: the device forgets the account's progress so the next person starts fresh. */
function forget() {
  set({ status: 'out' });
  synced = '';
  syncedRanked = '';
  updateSave(save => fresh(save));
}

/** Marks the device as this account's. Progress from no account joins it, progress from another account does not. */
function adopt(username: string, login?: string) {
  if (currentSave().owner !== username) syncedRanked = '';
  updateSave(save => {
    const owned = save.owner === username ? save : save.owner ? fresh(save, username) : { ...save, owner: username };
    return login ? { ...owned, login } : owned;
  });
  set({ status: 'in', username });
}

type Reply = { res: Response; body: Record<string, unknown> | null };

/** Fetches and reads the json body under one deadline, so a reply that stalls fails like any other. */
async function call(url: string, init?: RequestInit): Promise<Reply> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error(`${url} timed out`)), REQUEST_MS);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    return { res, body: await res.json().catch(() => null) };
  } finally {
    clearTimeout(timer);
  }
}

/** Sends the save and takes the merged one back. True when the account has everything this device has. */
async function push(): Promise<boolean> {
  if (account.status !== 'in') return false;
  const owner = account.username;
  try {
    const { res, body } = await call('/api/account/progress', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ save: currentSave() }),
    });
    // Checked after the body is in: the device may have moved to another account (here or in another tab) meanwhile.
    if (currentSave().owner !== owner) return false;
    // The session may have ended, or another tab may have logged back in. Only the server knows, so ask it.
    if (res.status === 401 || res.status === 403) {
      void loadAccount();
      return false;
    }
    const save = res.ok ? parseSave(body?.save) : null;
    if (!save) return retry();
    failures = 0;
    synced = content(save);
    // Merged into what is here now, so a guess made while the request was out is kept and pushed next.
    updateSave(local => ({ ...mergeSaves(local, save), owner, ...(local.login && { login: local.login }) }));
    const ranked = canon({ ...emptySave(), ranked: save.ranked });
    if (ranked !== syncedRanked) {
      syncedRanked = ranked;
      forgetBoards();
    }
    return true;
  } catch {
    return retry();
  }
}

export function sync() {
  const run = queue.then(push);
  queue = run;
  return run;
}

function pushSoon() {
  const save = currentSave();
  // Another tab logged in, so this logged out tab asks the server instead of playing on unsynced.
  if (account.status === 'out' && save.owner) return void loadAccount();
  if (leaving || account.status !== 'in') return;
  // Another tab logged out or into someone else, so ask the server who this is now.
  if (save.owner !== account.username) return void loadAccount();
  if (content(save) !== synced) later(PUSH_DELAY_MS);
}

async function check(): Promise<Who> {
  const at = session;
  const before = mark(currentSave());
  let username: string | null;
  try {
    const { res, body } = await call('/api/account');
    if (!res.ok || !body) throw new Error(`account check got ${res.status}`);
    username = typeof body.username === 'string' ? body.username : null;
  } catch {
    // Not knowing is not the same as logged out, so the device keeps its save and asks again later.
    if (at === session) {
      if (account.status === 'loading') set({ status: 'out' });
      setTimeout(() => void loadAccount(), backoff(checkFailures++));
    }
    return 'unknown';
  }
  if (at !== session) return 'unknown';
  // Another tab logged in or out while this was out, so the answer is old. Ask again once this check is done.
  if (mark(currentSave()) !== before) {
    setTimeout(() => void loadAccount(), 0);
    return 'unknown';
  }
  checkFailures = 0;
  if (username) {
    adopt(username);
    // Not awaited, so a 403 from this sync can start a fresh check instead of joining this one.
    void sync();
    return 'in';
  }
  if (currentSave().owner) forget();
  else set({ status: 'out' });
  return 'out';
}

/** Asks the server who is logged in. A session that ended clears the account's progress from the device. */
export const loadAccount = (): Promise<Who> => (checking ??= check().finally(() => (checking = undefined)));

/** Starts watching the save and asks who is logged in. Runs once, on the first subscriber. */
export function startAccount() {
  if (started) return;
  started = true;
  subscribeSave(pushSoon);
  void loadAccount();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  startAccount();
  return () => {
    listeners.delete(listener);
  };
}

export const currentAccount = () => account;
/** True while a logout is in flight. The account modal stays open until then, since a move made meanwhile would be cleared. */
export const loggingOut = () => leaving;
export const useAccount = () => useSyncExternalStore(subscribe, currentAccount, () => LOADING);

// The cookie may have landed even when the reply did not. Ask the server again, since a check already out started before it.
async function unsure(error: string) {
  await checking;
  if ((await loadAccount()) !== 'in' || account.status !== 'in') return error;
  // A login gets a fresh mark even when found this way, so a check from before it can't log it out.
  session++;
  adopt(account.username, crypto.randomUUID());
  return null;
}

/** Logs in or signs up, then joins this device's progress into the account. Returns an error to show, or null. */
export async function enter(kind: 'login' | 'signup', username: string, password: string): Promise<string | null> {
  const [at, before] = [session, mark(currentSave())];
  try {
    const { res, body } = await call(`/api/account/${kind}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    if (!res.ok && typeof body?.error === 'string') return body.error;
    if (typeof body?.username !== 'string') return unsure('Something went wrong. Try again.');
    // Another login or logout finished while this was out, so its cookie may not be ours. The server knows who is in.
    if (at !== session || mark(currentSave()) !== before) {
      void loadAccount();
      return null;
    }
    session++;
    adopt(body.username, crypto.randomUUID());
    await sync();
    return null;
  } catch {
    return unsure('Could not reach lgtm. Try again.');
  }
}

/** Sends the last changes, logs out, then clears this device so the next person starts fresh. Returns an error to show, or null. */
export async function leave(): Promise<string | null> {
  clearTimeout(timer);
  leaving = true;
  // Read before the last sync, so a log in another tab makes during it is seen and its session kept.
  const before = mark(currentSave());
  try {
    // A big import reaches the account in batches, so keep syncing until it has everything this device has.
    let saved = false;
    for (let i = 0; i < DRAIN_TRIES && !saved && mark(currentSave()) === before; i++) {
      if (!(await sync())) break;
      saved = content(currentSave()) === synced;
    }
    if (mark(currentSave()) !== before) {
      void loadAccount();
      return 'You logged in again in another tab, so you are still logged in.';
    }
    // Only a session the server confirms has ended makes it safe to clear progress that was not saved. That check clears it.
    if (!saved) return (await loadAccount()) === 'out' ? null : 'Could not save your progress, so you are still logged in. Try again.';
    const out = await call('/api/account/logout', { method: 'POST' }).catch(() => null);
    // The session may have ended even if the reply was lost. Ask the server, so the next game is not played on a dead session.
    if (!out?.res.ok) return (await loadAccount()) === 'out' ? null : 'Could not log out. Try again.';
  } finally {
    leaving = false;
  }
  session++;
  // Another tab may have logged in while this was out. Their save is not this logout's to clear.
  if (mark(currentSave()) === before) forget();
  else void loadAccount();
  return null;
}
