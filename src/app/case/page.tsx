import { devToolsOn } from '@/dev';
import { todayMeta } from '@/puzzle/puzzle';
import { puzzleStore } from '@/puzzle/store';
import { todayUtc } from '@/puzzle/today';
import { CaseView } from '@/ui/CaseView';
import { DevRegenerate } from '@/ui/DevRegenerate';
import { NoCase } from '@/ui/NoCase';
import { TopBar } from '@/ui/TopBar';

export const dynamic = 'force-dynamic';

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
