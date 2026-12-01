import { devToolsOn } from '@/dev';
import { todayMeta } from '@/puzzle/puzzle';
import { puzzleStore } from '@/puzzle/store';
import { todayUtc } from '@/puzzle/today';
import { pageMetadata } from '@/seo';
import { CaseView } from '@/ui/CaseView';
import { DevRegenerate } from '@/ui/DevRegenerate';
import { NoCase } from '@/ui/NoCase';
import { TopBar } from '@/ui/TopBar';

export const dynamic = 'force-dynamic';

export const metadata = pageMetadata({
  path: '/case',
  title: "Today's case",
  description: "Today's lgtm case: one TypeScript pull request with one real bug. Find the line a good reviewer would flag.",
});

export default async function TodayCase() {
  const today = todayUtc();
  const puzzle = await puzzleStore().forDate(today);
  return (
    <>
      <TopBar today={todayMeta(puzzle)} autoHowTo />
      {puzzle ? <CaseView key={`${puzzle.date}-${puzzle.title}`} puzzle={puzzle} kind="daily" /> : <NoCase />}
      {devToolsOn() && <DevRegenerate date={today} />}
    </>
  );
}
