import { addDays } from './coverage';

export type PageCheck = { path: string; status: number; text?: string };
export type PageRow = PageCheck & { got: number; found: boolean; pass: boolean; error?: string };

const NO_CASE = "Today's case did not arrive.";

/** What each route should serve for this set of puzzles on this UTC day. */
export function pageChecks({ puzzles, today }: { puzzles: { date: string; title: string }[]; today: string }): PageCheck[] {
  const todays = puzzles.find(p => p.date === today);
  const past = puzzles.filter(p => p.date < today).sort((a, b) => b.date.localeCompare(a.date))[0];
  return [
    { path: '/', status: 200, text: 'Find the line.' },
    { path: '/case', status: 200, text: todays?.title ?? NO_CASE },
    { path: '/archive', status: 200, text: 'Case archive' },
    ...(past ? [{ path: `/archive/${past.date}`, status: 200, text: past.title }] : []),
    { path: `/archive/${addDays(today, 1)}`, status: 404 },
    { path: '/leaderboard', status: 200, text: todays ? 'Leaderboard' : NO_CASE },
    { path: `/api/cases/${today}/stats`, status: 200, text: '"status"' },
  ];
}

// React escapes text and splits it with empty comments, so the html is cleaned before matching.
const plain = (html: string) =>
  html
    .replace(/<!-- -->/g, '')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

export async function runPageChecks({ checks, fetch, base }: { checks: PageCheck[]; fetch: typeof globalThis.fetch; base: string }) {
  return Promise.all(
    checks.map(async (check): Promise<PageRow> => {
      try {
        const res = await fetch(`${base}${check.path}`, { redirect: 'manual' });
        const found = check.text === undefined || plain(await res.text()).includes(check.text);
        return { ...check, got: res.status, found, pass: res.status === check.status && found };
      } catch (error) {
        return { ...check, got: 0, found: false, pass: false, error: (error as Error).message };
      }
    }),
  );
}
