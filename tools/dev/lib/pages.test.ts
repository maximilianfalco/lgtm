import { describe, expect, test } from 'vitest';
import { pageChecks, runPageChecks } from './pages';

const puzzles = [
  { date: '2026-11-29', title: 'Count pages from 1' },
  { date: '2026-11-28', title: 'Retry the upload' },
];

describe('pageChecks', () => {
  test('expects the no case page when today has no puzzle', () => {
    const checks = pageChecks({ puzzles, today: '2026-11-30' });
    expect(checks.find(check => check.path === '/case')?.text).toBe("Today's case did not arrive.");
  });

  test('expects the title on today and the latest past puzzle as a replay', () => {
    const checks = pageChecks({ puzzles, today: '2026-11-29' });
    expect(checks.find(check => check.path === '/case')?.text).toBe('Count pages from 1');
    expect(checks.find(check => check.path === '/archive/2026-11-28')).toMatchObject({ status: 200, text: 'Retry the upload' });
  });

  test('expects a future archive date to be a 404', () => {
    const checks = pageChecks({ puzzles, today: '2026-11-29' });
    expect(checks.find(check => check.path === '/archive/2026-11-30')?.status).toBe(404);
  });
});

describe('runPageChecks', () => {
  const html = (body: string, status = 200) => new Response(`<html><body>${body}</body></html>`, { status });

  test('matches text after decoding html entities', async () => {
    const fake: typeof fetch = async () => html('<h1>Today&#x27;s case did not arrive.</h1>');
    const rows = await runPageChecks({ checks: [{ path: '/case', status: 200, text: "Today's case did not arrive." }], fetch: fake, base: 'http://x' });
    expect(rows[0]).toMatchObject({ pass: true, got: 200, found: true });
  });

  test('fails a row on the wrong status or missing text', async () => {
    const fake: typeof fetch = async input => (String(input).endsWith('/a') ? html('nope', 500) : html('hello'));
    const rows = await runPageChecks({
      checks: [
        { path: '/a', status: 200, text: 'hello' },
        { path: '/b', status: 200, text: 'missing' },
      ],
      fetch: fake,
      base: 'http://x',
    });
    expect(rows.map(row => row.pass)).toStrictEqual([false, false]);
  });

  test('turns a network error into a failed row, not a throw', async () => {
    const fake: typeof fetch = async () => {
      throw new Error('ECONNREFUSED');
    };
    const rows = await runPageChecks({ checks: [{ path: '/', status: 200, text: 'x' }], fetch: fake, base: 'http://x' });
    expect(rows[0]).toMatchObject({ pass: false, got: 0, error: 'ECONNREFUSED' });
  });
});
