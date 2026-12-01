import { notFound, redirect } from 'next/navigation';
import { todayMeta } from '@/puzzle/puzzle';
import { puzzleStore } from '@/puzzle/store';
import { todayUtc } from '@/puzzle/today';
import { CaseView } from '@/ui/CaseView';
import { TopBar } from '@/ui/TopBar';

export const dynamic = 'force-dynamic';

export default async function Replay({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  const today = todayUtc();
  if (date === today) redirect('/case');
  const store = puzzleStore();
  const [puzzle, todays] = await Promise.all([date < today ? store.forDate(date) : undefined, store.forDate(today)]);
  if (!puzzle) notFound();
  return (
    <>
      <TopBar today={todayMeta(todays)} active="archive" />
      <CaseView key={date} puzzle={puzzle} kind="replay" />
    </>
  );
}
