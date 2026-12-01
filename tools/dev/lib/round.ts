import { addDays } from './coverage';

export type Step = { name: string; want: number; got: number; pass: boolean; body: unknown };

const TOKEN_HEADER = 'x-lgtm-token';
const json = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});
const solved = (token: unknown) => ({ token, tries: 1, leadsUsed: 0, status: 'solved' });

/** Plays a daily case over the API like the browser, then tries what a cheater would. `solvers` seeds finished games first. */
export async function playRound({ fetch, base, today, solvers }: { fetch: typeof globalThis.fetch; base: string; today: string; solvers: number }) {
  const api = (date: string, action: string) => `${base}/api/cases/${date}/${action}`;
  const call = async (path: string, init?: RequestInit) => {
    try {
      const res = await fetch(path, init);
      return { got: res.status, body: await res.json().catch(() => null) };
    } catch (error) {
      return { got: 0, body: (error as Error).message };
    }
  };

  for (let i = 0; i < solvers; i++) {
    const { body } = await call(api(today, 'open'), { method: 'POST' });
    await call(api(today, 'result'), json(solved((body as { token?: string })?.token)));
  }

  const steps: Step[] = [];
  const step = async (name: string, want: number, path: string, init?: RequestInit) => {
    const { got, body } = await call(path, init);
    steps.push({ name, want, got, pass: got === want, body });
    return body as Record<string, unknown> | null;
  };

  const token = (await step('open today', 200, api(today, 'open'), { method: 'POST' }))?.token;
  await step('send result', 200, api(today, 'result'), json(solved(token)));
  await step('send it again', 409, api(today, 'result'), json(solved(token)));
  await step('stats with token', 200, api(today, 'stats'), { headers: { [TOKEN_HEADER]: String(token) } });
  await step('open yesterday', 400, api(addDays(today, -1), 'open'), { method: 'POST' });
  await step('bad token', 401, api(today, 'result'), json(solved('not-a-token')));

  return { steps, code: steps.every(s => s.pass) ? 0 : 1 };
}
