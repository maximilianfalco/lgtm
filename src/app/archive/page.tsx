import { todayMeta } from '@/puzzle/puzzle';
import { puzzleStore } from '@/puzzle/store';
import { todayUtc } from '@/puzzle/today';
import { ArchiveTable } from '@/ui/ArchiveTable';
import { TopBar } from '@/ui/TopBar';

export const dynamic = 'force-dynamic';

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
