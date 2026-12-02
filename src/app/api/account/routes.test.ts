import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { log } from '@/log/log';
import { emptySave, saveToken } from '@/storage/save';
import { POST as open } from '../cases/[date]/open/route';
import { POST as result } from '../cases/[date]/result/route';
import { GET as stats } from '../cases/[date]/stats/route';
import { POST as logIn } from './login/route';
import { POST as logOut } from './logout/route';
import { PUT as sync } from './progress/route';
import { GET as me } from './route';
import { POST as signUp } from './signup/route';

const date = '2026-12-02';
const params = { params: Promise.resolve({ date }) };
let n = 0;

beforeEach(() => {
  vi.stubEnv('LGTM_DATA_DIR', mkdtempSync(join(tmpdir(), 'lgtm-account-')));
  vi.stubEnv('LGTM_SECRET', 'route-test-secret');
  vi.stubEnv('DATABASE_URL', '');
  vi.useFakeTimers({ now: Date.parse(`${date}T12:00:00Z`) });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const json = (body: unknown, cookie?: string, method = 'POST', type = 'application/json') =>
  new Request('http://x', {
    method,
    body: method === 'GET' ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    headers: { ...(cookie && { cookie }), ...(method !== 'GET' && { 'content-type': type }) },
  });

const cookieOf = (res: Response) => res.headers.get('set-cookie')!.split(';')[0];

async function newAccount() {
  const username = `player${++n}${Date.now() % 1000}`;
  const res = await signUp(json({ username, password: 'correct horse' }));
  return { username, res, cookie: cookieOf(res) };
}

async function playDaily(cookie?: string) {
  const { token } = await (await open(json(null), params)).json();
  vi.advanceTimersByTime(5000);
  await result(json({ token, tries: 1, leadsUsed: 0, status: 'solved' }, cookie), params);
  return token as string;
}

describe('account routes', () => {
  test('sign up sets an http only session cookie, and the account route reads it', async () => {
    const { username, res, cookie } = await newAccount();
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ username });
    expect(res.headers.get('set-cookie')).toMatch(/^lgtm_session=[^;]+; Path=\/; Expires=.+; HttpOnly; SameSite=Lax$/);
    expect(await (await me(json(null, cookie, 'GET'))).json()).toEqual({ username });
    expect(await (await me(new Request('http://x'))).json()).toEqual({ username: null });
  });

  test('log out ends the session but leaves the cookie alone, so a late reply cannot wipe a newer login, then log in starts a new one', async () => {
    const { username, cookie } = await newAccount();
    const out = await logOut(json(null, cookie));
    expect(out.status).toBe(204);
    expect(out.headers.get('set-cookie')).toBeNull();
    expect(await (await me(json(null, cookie, 'GET'))).json()).toEqual({ username: null });

    expect((await logIn(json({ username, password: 'nope nope' }))).status).toBe(401);
    const back = await logIn(json({ username, password: 'correct horse' }));
    expect(await (await me(json(null, cookieOf(back), 'GET'))).json()).toEqual({ username });
  });

  test('refuses bodies that are not json, so a form on another site cannot log someone in', async () => {
    const { username, cookie } = await newAccount();
    const form = `{"username":"${username}","password":"correct horse"}`;
    for (const res of [
      await logIn(json(form, undefined, 'POST', 'text/plain')),
      await signUp(json(form.replace(username, `${username}x`), undefined, 'POST', 'text/plain')),
      await sync(json({ save: emptySave() }, cookie, 'PUT', 'text/plain')),
    ]) {
      expect(res.status).toBe(415);
      expect(res.headers.get('set-cookie')).toBeNull();
    }
  });

  test('a logged in result shows on the board under the username', async () => {
    const { username, cookie } = await newAccount();
    const token = await playDaily(cookie);
    const board = await (await stats(new Request('http://x', { headers: { 'x-lgtm-token': token } }), params)).json();
    expect(board.standings).toEqual([{ rank: 1, name: username, timeMs: 5000, tries: 1, you: true }]);
  });

  test('syncing needs a session, merges the save and claims the times played before logging in', async () => {
    const token = await playDaily();
    const save = saveToken(emptySave(), date, token);
    expect((await sync(json({ save }, undefined, 'PUT'))).status).toBe(401);

    const { username, cookie } = await newAccount();
    const res = await sync(json({ save }, cookie, 'PUT'));
    expect(await res.json()).toEqual({ save: { ...save, ranked: { [date]: { token, sent: true } } } });
    const board = await (await stats(new Request('http://x'), params)).json();
    expect(board.standings[0].name).toBe(username);
  });

  test('sync refuses a bad save and a huge body', async () => {
    const { cookie } = await newAccount();
    expect((await sync(json({ save: { version: 3 } }, cookie, 'PUT'))).status).toBe(400);
    expect((await sync(json('{oops', cookie, 'PUT'))).status).toBe(400);
    expect((await sync(json({ save: emptySave(), pad: 'x'.repeat(600_000) }, cookie, 'PUT'))).status).toBe(413);
  });

  test('logs sign ups and failed log ins without passwords or cookies', async () => {
    const info = vi.spyOn(log, 'info');
    const warn = vi.spyOn(log, 'warn');
    const { username, cookie } = await newAccount();
    await logIn(json({ username, password: 'wrong horse' }));
    expect(info).toHaveBeenCalledWith({ route: 'signup', username }, 'account created');
    expect(warn).toHaveBeenCalledWith({ route: 'login', status: 401 }, 'log in rejected');
    const logged = JSON.stringify([...info.mock.calls, ...warn.mock.calls]);
    expect(logged).not.toContain('correct horse');
    expect(logged).not.toContain('wrong horse');
    expect(logged).not.toContain(cookie.split('=')[1]);
  });
});
