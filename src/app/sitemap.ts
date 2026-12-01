import type { MetadataRoute } from 'next';
import { puzzleStore } from '@/puzzle/store';
import { todayUtc } from '@/puzzle/today';
import { SITE_URL, sitemapEntries } from '@/seo';

// Read at request time: the case list grows daily, and the build has no db.
export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return sitemapEntries({ base: SITE_URL, today: todayUtc(), puzzles: await puzzleStore().summaries(todayUtc()) });
}
