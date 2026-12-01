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
  const puzzles = (await puzzleStore().all()).filter(p => p.date <= today);
  const cases = puzzles.map(({ number, date, title, difficulty, language }) => ({ number, date, title, difficulty, language }));
  return (
    <>
      <TopBar today={todayMeta(puzzles.find(p => p.date === today))} active="archive" />
      <ArchiveTable cases={cases} today={today} />
    </>
  );
}
