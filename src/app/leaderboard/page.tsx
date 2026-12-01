import { todayMeta } from '@/puzzle/puzzle';
import { puzzleStore } from '@/puzzle/store';
import { todayUtc } from '@/puzzle/today';
import { pageMetadata } from '@/seo';
import { Leaderboard } from '@/ui/Leaderboard';
import { NoCase } from '@/ui/NoCase';
import { TopBar } from '@/ui/TopBar';

export const dynamic = 'force-dynamic';

export const metadata = pageMetadata({
  path: '/leaderboard',
  title: 'Leaderboard',
  description: "How today's lgtm solve times compare, as a percentile once 10 people have solved the case.",
});

export default async function LeaderboardPage() {
  const meta = todayMeta(await puzzleStore().forDate(todayUtc()));
  return (
    <>
      <TopBar today={meta} active="leaderboard" />
      {meta ? <Leaderboard today={meta} /> : <NoCase />}
    </>
  );
}
