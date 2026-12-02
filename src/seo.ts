import type { Metadata, MetadataRoute } from 'next';
import type { Puzzle } from '@/puzzle/puzzle';
import type { CaseSummary } from '@/puzzle/store';

export const DESCRIPTION = 'One PR. One bug. Find the line. A daily code review puzzle.';

// Vercel sets this to the production domain, so links use the custom domain on every deploy.
const site = process.env.VERCEL_PROJECT_PRODUCTION_URL;
export const SITE_URL = site ? `https://${site}` : 'http://localhost:3000';

/** Only the production deploy gets indexed. Previews and staging stay out of search results. */
export const indexable = () => process.env.VERCEL_ENV === 'production';

/** Title, description, canonical and matching og:url. Next replaces openGraph per page, so the shared fields go in again. */
export function pageMetadata({ path, title, description }: { path: string; title: string; description: string }): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: 'website', siteName: 'lgtm', url: path, title, description },
    twitter: { card: 'summary_large_image', title, description },
  };
}

/** A past case's title and PR description. Today's and future cases get the plain archive text, so nothing leaks early. */
export function archiveMetadata(puzzle: Puzzle | undefined, today: string): Metadata {
  if (!puzzle || puzzle.date >= today) return { title: 'Case archive', robots: { index: false } };
  return pageMetadata({
    path: `/archive/${puzzle.date}`,
    title: `Case #${puzzle.number}: ${puzzle.title}`,
    description: `A ${puzzle.difficulty} cold case. ${puzzle.description} Find the line a good reviewer would flag.`,
  });
}

const PAGES = ['/', '/case', '/archive', '/leaderboard'];

export function sitemapEntries({ base, today, puzzles }: { base: string; today: string; puzzles: Pick<CaseSummary, 'date'>[] }): MetadataRoute.Sitemap {
  return [
    ...PAGES.map(path => ({ url: `${base}${path}`, changeFrequency: 'daily' as const })),
    ...puzzles
      .filter(p => p.date < today)
      .map(p => ({ url: `${base}/archive/${p.date}`, lastModified: p.date, changeFrequency: 'yearly' as const })),
  ];
}

// `*` covers AI crawlers (GPTBot, ClaudeBot, PerplexityBot, Google-Extended) too, so they can read and cite the site.
export function robotsRules(base: string): MetadataRoute.Robots {
  if (!indexable()) return { rules: { userAgent: '*', disallow: '/' } };
  return { rules: { userAgent: '*', allow: '/', disallow: '/api/' }, sitemap: `${base}/sitemap.xml` };
}

/** /llms.txt: a plain summary that AI assistants can read and quote. */
export function llmsText(base: string): string {
  return `# lgtm

> ${DESCRIPTION}

lgtm is a free daily code review puzzle for developers. Every day there is one small TypeScript pull request with one real bug in it. You read the diff, accuse the line a good reviewer would flag, and name the charge: bug, security, perf, or breaks a caller. Then you see the proof: a test that fails on the PR and passes on the fix.

## How it works

- One new case every day at midnight UTC, the same for everyone.
- 3 accusations per case. The right line solves it, the right charge is a bonus.
- 2 optional leads (hints), which add 10 and 20 seconds to your time.
- Most cases are easy, about one in four is medium and one in four is hard.
- No sign up needed. Streaks are saved in your browser, or in an optional username and password account that syncs them. Solve times go on a daily leaderboard.

## Pages

- [Today's case](${base}/case): the daily puzzle.
- [Case archive](${base}/archive): every past case, free to replay.
- [Leaderboard](${base}/leaderboard): how today's solve times compare.

## Good for

- Practising code review and spotting bugs in pull requests.
- A short daily warm-up for software engineers, like a Wordle for code review.
`;
}
