import { todayMeta } from '@/puzzle/puzzle';
import { puzzleStore } from '@/puzzle/store';
import { todayUtc } from '@/puzzle/today';
import { pageMetadata } from '@/seo';
import { ArchiveTable } from '@/ui/ArchiveTable';
import { TopBar } from '@/ui/TopBar';

export const dynamic = 'force-dynamic';

export const metadata = pageMetadata({
  path: '/archive',
  title: 'Case archive',
  description: 'Every past lgtm case, free to replay. Small TypeScript pull requests, each with one real bug to find.',
});

export default async function Archive() {
  const today = todayUtc();
  const cases = await puzzleStore().summaries(today);
  return (
    <>
      <TopBar today={todayMeta(cases.find(c => c.date === today))} active="archive" />
      <ArchiveTable cases={cases} today={today} />
    </>
  );
}
