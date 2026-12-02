'use client';

import { useSyncExternalStore } from 'react';
import { forgetBoards } from '@/leaderboard/client';
import { emptySave, mergeSaves, parseSave, type Save } from '@/storage/save';
import { currentSave, subscribeSave, updateSave } from '@/storage/useSave';

export type Account = { status: 'loading' } | { status: 'out' } | { status: 'in'; username: string };
/** What the server said about who is logged in. 'unknown' means it could not be asked, or the answer came back stale. */
type Who = 'in' | 'out' | 'unknown';

const PUSH_DELAY_MS = 1000;
const RETRY_MS = 5000;
const MAX_RETRY_MS = 60_000;
const DRAIN_TRIES = 25;
const REQUEST_MS = 15_000;
const LOADING: Account = { status: 'loading' };

/** Who this tab is logged in as. Components read it through `useAccount`. */
const me: { account: Account; started: boolean; listeners: Set<() => void> } = { account: LOADING, started: false, listeners: new Set() };

/** The save and ranked tokens the server last sent back (so only real changes go up), the push queue and its retries. */
const pushes: { synced: string; ranked: string; queue: Promise<unknown>; timer?: ReturnType<typeof setTimeout>; failures: number } = {
  synced: '',
  ranked: '',
  queue: Promise.resolve(),
  failures: 0,
};

/** The account check in flight, so callers share one request, and its retries. */
const checks: { running?: Promise<Who>; failures: number } = { failures: 0 };

/** `session` goes up on every log in and log out, so work that started before one is ignored. While `leaving`, nothing new goes up. */
const guard: { session: number; leaving: boolean } = { session: 0, leaving: false };

function setAccount(next: Account) {
  me.account = next;
  me.listeners.forEach(listener => listener());
}

// The client and server merges order keys differently, so saves are compared as json with sorted keys.
const sortKeys = (_: string, value: unknown) =>
  value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))) : value;
const sortedJson = (value: unknown) => JSON.stringify(value, sortKeys);

// What the server keeps. The device's owner and login stay on the device.
const serverPart = (save: Save) => sortedJson({ ...save, owner: undefined, login: undefined });

// Who the device is on right now, across tabs. A reply that started under another mark is stale.
function deviceMark() {
  const { owner = '', login = '' } = currentSave();
  return `${owner} ${login}`;
}

const blankSave = (save: Save, owner?: string): Save => ({ ...emptySave(), settings: save.settings, ...(owner && { owner }) });

/** Logged out here or by the server: the device forgets the account's progress, so the next person starts fresh. */
function clearDevice() {
  setAccount({ status: 'out' });
  pushes.synced = '';
  pushes.ranked = '';
  updateSave(save => blankSave(save));
}

/** Marks the device as this account's. Progress from no account joins it, progress from another account does not. */
function adopt(username: string, login?: string) {
  if (currentSave().owner !== username) pushes.ranked = '';
  updateSave(save => {
    const owned = save.owner === username ? save : save.owner ? blankSave(save, username) : { ...save, owner: username };
    return login ? { ...owned, login } : owned;
  });
  setAccount({ status: 'in', username });
}

/** A new login. Its fresh login id makes every reply and check that started before it stale, in every tab. */
function startSession(username: string) {
  guard.session++;
  adopt(username, crypto.randomUUID());
}

type Reply = { res: Response; body: Record<string, unknown> | null };

/** Fetches and reads the json body under one deadline, so a reply that stalls fails like any other. */
async function request(url: string, init?: RequestInit): Promise<Reply> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error(`${url} timed out`)), REQUEST_MS);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    return { res, body: await res.json().catch(() => null) };
  } finally {
    clearTimeout(timer);
  }
}

const sendJson = (url: string, method: 'POST' | 'PUT', body: unknown) =>
  request(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

const backoff = (failures: number) => Math.min(RETRY_MS * 2 ** failures, MAX_RETRY_MS);

function pushIn(ms: number) {
  clearTimeout(pushes.timer);
  pushes.timer = setTimeout(() => void sync(), ms);
}

function retryLater(): false {
  if (!guard.leaving && me.account.status === 'in') pushIn(backoff(pushes.failures++));
  return false;
}

/** Takes in the merged save. It merges into what is here now, so a move made while the request was out is kept and pushed next. */
function takeSynced(save: Save, owner: string) {
  pushes.failures = 0;
  pushes.synced = serverPart(save);
  updateSave(local => ({ ...mergeSaves(local, save), owner, ...(local.login && { login: local.login }) }));
  const ranked = sortedJson(save.ranked);
  if (ranked !== pushes.ranked) {
    pushes.ranked = ranked;
    forgetBoards();
  }
}

/** Sends the save and takes the merged one back. True when the account has everything this device sent. */
async function push(): Promise<boolean> {
  if (me.account.status !== 'in') return false;
  const owner = me.account.username;
  try {
    const { res, body } = await sendJson('/api/account/progress', 'PUT', { save: currentSave() });
    // Checked after the body is in: the device may have moved to another account (here or in another tab) meanwhile.
    if (currentSave().owner !== owner) return false;
    // The session may have ended, or another tab logged back in. Only the server knows, so ask it.
    if (res.status === 401 || res.status === 403) {
      void loadAccount();
      return false;
    }
    const save = res.ok ? parseSave(body?.save) : null;
    if (!save) return retryLater();
    takeSynced(save, owner);
    return true;
  } catch {
    return retryLater();
  }
}

/** Pushes the save after the pushes before it are done, so replies never land out of order. */
export function sync() {
  const run = pushes.queue.then(push);
  pushes.queue = run;
  return run;
}

/** Runs on every save change, in this tab or another one. */
function onSaveChange() {
  const save = currentSave();
  const { account } = me;
  // Another tab logged in, so this logged out tab asks the server instead of playing on unsynced.
  if (account.status === 'out' && save.owner) return void loadAccount();
  if (guard.leaving || account.status !== 'in') return;
  // Another tab logged out or into someone else, so ask the server who this is now.
  if (save.owner !== account.username) return void loadAccount();
  if (serverPart(save) !== pushes.synced) pushIn(PUSH_DELAY_MS);
}

/** The logged in username, or null for nobody. Throws when the server can't be asked. */
async function whoIsIn(): Promise<string | null> {
  const { res, body } = await request('/api/account');
  if (!res.ok || !body) throw new Error(`account check got ${res.status}`);
  return typeof body.username === 'string' ? body.username : null;
}

async function check(): Promise<Who> {
  const [session, mark] = [guard.session, deviceMark()];
  let username: string | null;
  try {
    username = await whoIsIn();
  } catch {
    // Not knowing is not the same as logged out, so the device keeps its save and asks again later.
    if (session === guard.session) {
      if (me.account.status === 'loading') setAccount({ status: 'out' });
      setTimeout(() => void loadAccount(), backoff(checks.failures++));
    }
    return 'unknown';
  }
  if (session !== guard.session) return 'unknown';
  // Another tab logged in or out while this was out, so the answer is old. Ask again once this check is done.
  if (deviceMark() !== mark) {
    setTimeout(() => void loadAccount(), 0);
    return 'unknown';
  }
  checks.failures = 0;
  if (!username) {
    if (currentSave().owner) clearDevice();
    else setAccount({ status: 'out' });
    return 'out';
  }
  adopt(username);
  // Not awaited, so a 403 from this sync can start a fresh check instead of joining this one.
  void sync();
  return 'in';
}

/** Asks the server who is logged in. A session that ended clears the account's progress from the device. */
export const loadAccount = (): Promise<Who> => (checks.running ??= check().finally(() => (checks.running = undefined)));

/** Starts watching the save and asks who is logged in. Runs once, on the first subscriber. */
export function startAccount() {
  if (me.started) return;
  me.started = true;
  subscribeSave(onSaveChange);
  void loadAccount();
}

function subscribe(listener: () => void) {
  me.listeners.add(listener);
  startAccount();
  return () => {
    me.listeners.delete(listener);
  };
}

export const currentAccount = () => me.account;
/** True while a logout is in flight. The account modal stays open until then, since a move made meanwhile would be cleared. */
export const loggingOut = () => guard.leaving;
export const useAccount = () => useSyncExternalStore(subscribe, currentAccount, () => LOADING);

// The cookie may have landed even when the reply did not, so ask the server.
// A check already out started before this login, so it is waited out and a fresh one asked.
async function recoverLogin(error: string) {
  await checks.running;
  if ((await loadAccount()) !== 'in' || me.account.status !== 'in') return error;
  startSession(me.account.username);
  return null;
}

/** Logs in or signs up, then joins this device's progress into the account. Returns an error to show, or null. */
export async function enter(kind: 'login' | 'signup', username: string, password: string): Promise<string | null> {
  const [session, mark] = [guard.session, deviceMark()];
  try {
    const { res, body } = await sendJson(`/api/account/${kind}`, 'POST', { username, password });
    if (!res.ok && typeof body?.error === 'string') return body.error;
    if (typeof body?.username !== 'string') return recoverLogin('Something went wrong. Try again.');
    // Another login or logout finished while this was out, so the cookie may not be ours. The server knows who is in.
    if (session !== guard.session || deviceMark() !== mark) {
      void loadAccount();
      return null;
    }
    startSession(body.username);
    await sync();
    return null;
  } catch {
    return recoverLogin('Could not reach lgtm. Try again.');
  }
}

/** Keeps syncing until the account has everything this device has, since a big import goes up in batches. Stops if the device mark changes. */
async function drain(mark: string): Promise<boolean> {
  for (let i = 0; i < DRAIN_TRIES && deviceMark() === mark; i++) {
    if (!(await sync())) return false;
    if (serverPart(currentSave()) === pushes.synced) return true;
  }
  return false;
}

// Only a session the server confirms has ended makes it safe to clear progress that was not saved. That check clears it.
const confirmOut = async (error: string) => ((await loadAccount()) === 'out' ? null : error);

/** Sends the last changes, logs out, then clears this device so the next person starts fresh. Returns an error to show, or null. */
export async function leave(): Promise<string | null> {
  clearTimeout(pushes.timer);
  guard.leaving = true;
  // Read before the last sync, so a login another tab makes during it is seen and its session kept.
  const mark = deviceMark();
  try {
    const saved = await drain(mark);
    if (deviceMark() !== mark) {
      void loadAccount();
      return 'You logged in again in another tab, so you are still logged in.';
    }
    if (!saved) return confirmOut('Could not save your progress, so you are still logged in. Try again.');
    const out = await request('/api/account/logout', { method: 'POST' }).catch(() => null);
    // The session may have ended even if the reply was lost, so ask instead of playing on a dead session.
    if (!out?.res.ok) return confirmOut('Could not log out. Try again.');
  } finally {
    guard.leaving = false;
  }
  guard.session++;
  // Another tab may have logged in meanwhile. Its save is not this logout's to clear.
  if (deviceMark() === mark) clearDevice();
  else void loadAccount();
  return null;
}
