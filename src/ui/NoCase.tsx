'use client';

import { useRouter } from 'next/navigation';
import { savedStreaks } from '@/storage/save';
import { todayUtc } from '@/puzzle/today';
import { useSave } from '@/storage/useSave';
import { Button, ButtonLink, Eyebrow, Stamp } from './bits';

export function NoCase() {
  const router = useRouter();
  const streak = savedStreaks(useSave(), todayUtc()).daily;
  return (
    <main className="mx-auto w-full max-w-[960px] px-4 py-6">
      <Eyebrow className="text-remove">Case file · not found</Eyebrow>
      <h1 className="mb-4 mt-1 text-2xl font-bold tracking-tight">Today&apos;s case did not arrive.</h1>
      <section className="overflow-hidden rounded-lg border border-line bg-surface">
        <header className="border-b border-line bg-surface-sunk px-4 py-2.5 font-mono text-xs">
          GET /cases/today <span className="ml-1 text-remove">503</span>
        </header>
        <div className="flex flex-col items-center px-6 py-12 text-center">
          <Stamp text="No case filed" tone="remove" small />
          <h2 className="mb-2 mt-8 max-w-[600px] text-xl font-bold">We could not load the case. That one is on us.</h2>
          <p className="max-w-[420px] text-ink-muted">
            The clock has not started and your streak{streak ? ` of ${streak}` : ''} is safe. Try again, or work a cold case from the archive while we fix it.
          </p>
          <div className="mt-6 flex w-full flex-col gap-3 md:w-auto md:flex-row">
            <Button tone="primary" onClick={() => router.refresh()}>
              Try again
            </Button>
            <ButtonLink href="/archive">Open the archive</ButtonLink>
          </div>
        </div>
      </section>
    </main>
  );
}
