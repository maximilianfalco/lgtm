import { todayMeta } from '@/puzzle/puzzle';
import { puzzleStore } from '@/puzzle/store';
import { todayUtc } from '@/puzzle/today';
import { Leaderboard } from '@/ui/Leaderboard';
import { NoCase } from '@/ui/NoCase';
import { TopBar } from '@/ui/TopBar';

export const dynamic = 'force-dynamic';

export default async function LeaderboardPage() {
  const meta = todayMeta(await puzzleStore().forDate(todayUtc()));
  return (
    <>
      <TopBar today={meta} active="leaderboard" />
      {meta ? <Leaderboard today={meta} /> : <NoCase />}
    </>
  );
}
