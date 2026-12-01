import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Puzzle } from '@/puzzle/puzzle';
import { archiveMetadata, indexable, llmsText, pageMetadata, robotsRules, sitemapEntries } from './seo';

const base = 'https://www.lgtmdev.com';
const on = (date: string, number: number, title = `Case ${number}`) => ({ date, number, title, difficulty: 'easy', description: 'Adds a helper.' }) as Puzzle;

afterEach(() => vi.unstubAllEnvs());

describe('pageMetadata', () => {
  test('canonical and og:url are the same path', () => {
    const meta = pageMetadata({ path: '/archive', title: 'Case archive', description: 'Every past case.' });
    expect(meta.alternates?.canonical).toBe('/archive');
    expect(meta.openGraph?.url).toBe('/archive');
  });

  test('keeps the site name and card type, since a page openGraph replaces the layout one', () => {
    const meta = pageMetadata({ path: '/case', title: "Today's case", description: 'x' });
    expect(meta.openGraph).toMatchObject({ siteName: 'lgtm', type: 'website', title: "Today's case", description: 'x' });
    expect(meta.twitter).toMatchObject({ card: 'summary_large_image', title: "Today's case", description: 'x' });
  });
});

describe('archiveMetadata', () => {
  test('a past case gets its number and title', () => {
    expect(archiveMetadata(on('2026-11-28', 41, 'Cache user permissions'), '2026-12-01')).toMatchObject({
      title: 'Case #41: Cache user permissions',
      alternates: { canonical: '/archive/2026-11-28' },
    });
  });

  test("today's and future cases say nothing about the case", () => {
    expect(JSON.stringify(archiveMetadata(on('2026-12-01', 44, 'Secret today'), '2026-12-01'))).not.toContain('Secret');
    expect(JSON.stringify(archiveMetadata(on('2026-12-02', 45, 'Secret tomorrow'), '2026-12-01'))).not.toContain('Secret');
  });
});

describe('sitemapEntries', () => {
  test('lists the pages and past cases only, never today or tomorrow', () => {
    const urls = sitemapEntries({ base, today: '2026-12-01', puzzles: [on('2026-12-02', 45), on('2026-12-01', 44), on('2026-11-30', 43)] }).map(e => e.url);
    expect(urls).toEqual([`${base}/`, `${base}/case`, `${base}/archive`, `${base}/leaderboard`, `${base}/archive/2026-11-30`]);
  });
});

describe('indexing', () => {
  test('only the production deploy is indexable', () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    expect(indexable()).toBe(true);
    vi.stubEnv('VERCEL_ENV', 'preview');
    expect(indexable()).toBe(false);
    vi.stubEnv('VERCEL_ENV', '');
    expect(indexable()).toBe(false);
  });

  test('production allows crawling except the api, and points at the sitemap', () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    expect(robotsRules(base)).toEqual({ rules: { userAgent: '*', allow: '/', disallow: '/api/' }, sitemap: `${base}/sitemap.xml` });
  });

  test('previews and staging block every crawler', () => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    expect(robotsRules(base)).toEqual({ rules: { userAgent: '*', disallow: '/' } });
  });
});

describe('llmsText', () => {
  test('says what lgtm is and links the main pages with full urls', () => {
    const text = llmsText(base);
    expect(text.startsWith('# lgtm\n')).toBe(true);
    expect(text).toContain('daily code review puzzle');
    for (const path of ['/case', '/archive', '/leaderboard']) expect(text).toContain(`(${base}${path})`);
  });
});
